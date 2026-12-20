import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Define mocks using vi.hoisted so they're available before imports
const { mockDdbSend } = vi.hoisted(() => ({
  mockDdbSend: vi.fn(),
}));

// Mock modules BEFORE importing handler
vi.mock("@aws-sdk/client-dynamodb", () => ({
  DynamoDBClient: vi.fn(() => ({ send: mockDdbSend })),
  GetItemCommand: vi.fn().mockImplementation((args) => ({ __type: "GetItemCommand", ...args })),
  TransactWriteItemsCommand: vi.fn().mockImplementation((args) => ({ __type: "TransactWriteItemsCommand", ...args })),
  QueryCommand: vi.fn().mockImplementation((args) => ({ __type: "QueryCommand", ...args })),
}));

vi.mock("@aws-sdk/util-dynamodb", () => ({
  marshall: vi.fn((obj) => obj),
  unmarshall: vi.fn((obj) => obj),
}));

vi.mock("crypto", () => ({
  randomUUID: vi.fn(() => "test-uuid-reward"),
}));

// Import handler AFTER mocks are set up
import { handler } from "../amplify/functions/rewards-processor/handler";

// Per-test mock responses storage - use a single queue
let mockResponses: Array<{ response: any }> = [];
let responseIndex = 0;

beforeEach(() => {
  mockDdbSend.mockClear();
  mockResponses = [];
  responseIndex = 0;

  mockDdbSend.mockImplementation((command) => {
    if (responseIndex >= mockResponses.length) {
      return Promise.resolve({});
    }
    const response = mockResponses[responseIndex].response;
    responseIndex++;
    if (response instanceof Error) {
      throw response;
    }
    return Promise.resolve(response);
  });

  process.env.REWARD_TABLE_NAME = "test-rewards";
  process.env.USER_PROFILE_TABLE_NAME = "test-profiles";
  process.env.DONATION_TABLE_NAME = "test-donations";
  process.env.PICKUP_TABLE_NAME = "test-pickups";
  process.env.AUDIT_TABLE_NAME = "test-audit";
  process.env.AWS_REGION = "us-east-1";
});

afterEach(() => {
  mockDdbSend.mockReset();
});

// Helper to add expected responses in order
function expectResponse(response: any) {
  mockResponses.push({ response });
}

function createTxError() {
  const err = new Error("TransactionCanceledException");
  err.name = "TransactionCanceledException";
  return err;
}

describe("rewards-processor handler", () => {
  describe("awardRewardPoints", () => {
    it("should successfully award points for verified donation", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      const profile = {
        userId: "donor-1",
        rewardPoints: 100,
        totalDonations: 5,
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup by donation
      expectResponse({ Items: [] }); // Query reward by donation (none)
      expectResponse({ Item: profile }); // GetItem profile
      expectResponse({}); // TransactWrite

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Donation verified and picked up",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.id).toBe("test-uuid-reward");
      expect(body.donorId).toBe("donor-1");
      expect(body.donationId).toBe("donation-1");
      expect(body.points).toBe(50);
      expect(body.status).toBe("AWARDED");
      expect(body.donorProfile.rewardPoints).toBe(150); // 100 + 50
      expect(body.donorProfile.totalDonations).toBe(6); // 5 + 1
    });

    it("should return 404 if donation not found", async () => {
      expectResponse({ Item: undefined }); // GetItem donation

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "nonexistent",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Donation not found");
    });

    it("should return 403 if donation doesn't belong to donor", async () => {
      const donation = {
        id: "donation-1",
        donorId: "other-donor",
        status: "INSPECTED",
      };

      expectResponse({ Item: donation }); // GetItem donation

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toBe("Donation does not belong to this donor");
    });

    it("should return 409 if donation not eligible for reward", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "PENDING", // Not yet inspected
      };

      expectResponse({ Item: donation }); // GetItem donation

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be inspected before rewards");
    });

    it("should return 409 if no pickup record found", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [] }); // Query pickup - no pickup

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toBe("No pickup record found for this donation");
    });

    it("should return 409 if pickup inspection not complete", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "COLLECTED", // Not yet inspected
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("inspection not complete");
    });

    it("should return 409 if reward already awarded", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      const existingReward = {
        id: "reward-1",
        donorId: "donor-1",
        donationId: "donation-1",
        status: "AWARDED",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [existingReward] }); // Query reward - existing reward

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toBe("Reward already awarded for this donation");
    });

    it("should return 404 if donor profile not found", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward
      expectResponse({ Item: undefined }); // GetItem profile - not found

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Donor profile not found");
    });

    it("should return 400 for missing or invalid fields", async () => {
      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            // missing donationId, points, reason
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should return 400 for zero or negative points", async () => {
      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 0,
            reason: "Test",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    // NEW TEST: Donor attempts to award themselves reward points (unauthorized)
    it("should reject reward award from non-admin user (donor attempting to self-award)", async () => {
      // The handler now requires ADMIN role for awardRewardPoints
      // This test verifies that a donor (non-admin) cannot award themselves points
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      const profile = {
        userId: "donor-1",
        rewardPoints: 100,
        totalDonations: 5,
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward
      expectResponse({ Item: profile }); // GetItem profile
      expectResponse({}); // TransactWrite

      const event = {
        body: JSON.stringify({
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Self-awarded",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["DONOR"], // Non-admin user
              sub: "donor-1",
              email: "donor@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      // Should reject with 403 because user is not ADMIN
      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toBe("Forbidden: Requires one of roles: ADMIN");
    });
  });

  describe("checkRewardEligibility", () => {
    it("should return eligible for inspected donation with completed pickup", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.eligible).toBe(true);
      expect(body.donationStatus).toBe("INSPECTED");
      expect(body.pickupStatus).toBe("INSPECTION_COMPLETE");
      expect(body.rewardStatus).toBe("NONE");
    });

    it("should return not eligible for pending donation", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "PENDING",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.eligible).toBe(false);
      expect(body.reason).toContain("not yet eligible");
    });

    // SECURITY FIX TESTS: Authorization for checkRewardEligibility
    it("should allow donor to check their own donation eligibility", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["DONOR"],
              sub: "donor-1", // Same as donation.donorId
              email: "donor@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.eligible).toBe(true);
    });

    it("should reject donor checking another donor's donation eligibility", async () => {
      const donation = {
        id: "donation-1",
        donorId: "other-donor",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["DONOR"],
              sub: "donor-1", // Different from donation.donorId
              email: "donor@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toBe("Forbidden: You can only check eligibility for your own donations");
    });

    it("should reject volunteer checking donation eligibility", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["VOLUNTEER"],
              sub: "volunteer-1",
              email: "volunteer@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toBe("Forbidden: You can only check eligibility for your own donations");
    });

    it("should reject shelter checking donation eligibility", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["SHELTER"],
              sub: "shelter-1",
              email: "shelter@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toBe("Forbidden: You can only check eligibility for your own donations");
    });

    it("should allow admin to check any donation eligibility", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "INSPECTED",
      };

      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        status: "INSPECTION_COMPLETE",
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Items: [] }); // Query reward - no existing reward

      const event = {
        body: JSON.stringify({
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        }),
        requestContext: {
          authorizer: {
            claims: {
              "cognito:groups": ["ADMIN"],
              sub: "admin-1",
              email: "admin@example.com",
            },
          },
        },
      };

      const result = await handler(event as any);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.eligible).toBe(true);
    });
  });
});