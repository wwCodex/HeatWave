import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { APIGatewayProxyEvent } from "aws-lambda";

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

// Import processEvent AFTER mocks are set up
import { processEvent } from "../amplify/functions/rewards-processor/handler";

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
  const err = new Error("TransactionCanceledException") as Error & {
    cancellationReasons?: Array<{ Code?: string }>;
  };
  err.name = "TransactionCanceledException";
  err.cancellationReasons = [{ Code: "ConditionalCheckFailed" }];
  return err;
}

// Helper to create a valid APIGatewayProxyEvent for testing
function createTestEvent(body: object, claims: Record<string, string>): APIGatewayProxyEvent {
  return {
    body: JSON.stringify(body),
    headers: {},
    multiValueHeaders: {},
    httpMethod: "POST",
    isBase64Encoded: false,
    path: "/rewards",
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      authorizer: {
        claims,
      },
      accountId: "123456789012",
      apiId: "api-id",
      httpMethod: "POST",
      identity: {
        accessKey: null,
        accountId: null,
        apiKey: null,
        apiKeyId: null,
        caller: null,
        clientCert: null,
        cognitoAuthenticationProvider: null,
        cognitoAuthenticationType: null,
        cognitoIdentityId: null,
        cognitoIdentityPoolId: null,
        principalOrgId: null,
        sourceIp: "127.0.0.1",
        user: null,
        userAgent: "test-agent",
        userArn: null,
      },
      path: "/rewards",
      protocol: "HTTP/1.1",
      requestId: "test-request-id",
      requestTime: "19/Dec/2026:00:00:00 +0000",
      requestTimeEpoch: 1703030400000,
      resourceId: "resource-id",
      resourcePath: "/rewards",
      stage: "test",
    },
    resource: "/rewards",
  };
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
      expectResponse({}); // GetItem reward by deterministic id (none existing)
      expectResponse({ Item: profile }); // GetItem profile
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Donation verified and picked up",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.id).toBe("reward#donation-1"); // deterministic id
      expect(body.donorId).toBe("donor-1");
      expect(body.donationId).toBe("donation-1");
      expect(body.points).toBe(50);
      expect(body.status).toBe("AWARDED");
      expect(body.donorProfile.rewardPoints).toBe(150); // 100 + 50
      expect(body.donorProfile.totalDonations).toBe(6); // 5 + 1
    });

    it("should return 404 if donation not found", async () => {
      expectResponse({ Item: undefined }); // GetItem donation

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "nonexistent",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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
      expectResponse({ Item: existingReward }); // GetItem reward - existing reward (deterministic id)

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Donor profile not found");
    });

    it("should return 400 for missing or invalid fields", async () => {
      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            // missing donationId, points, reason
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should return 400 for zero or negative points", async () => {
      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 0,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should reject non-integer points (NaN prevention)", async () => {
      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: NaN,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should handle missing rewardPoints and totalDonations fields safely", async () => {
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
        // rewardPoints and totalDonations intentionally missing
      };

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup by donation
      expectResponse({}); // GetItem reward by deterministic id (none existing)
      expectResponse({ Item: profile }); // GetItem profile (missing numeric fields)
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.id).toBe("reward#donation-1");
      expect(body.donorProfile.rewardPoints).toBe(50); // 0 + 50 (missing defaults to 0)
      expect(body.donorProfile.totalDonations).toBe(1); // 0 + 1 (missing defaults to 0)
    });

    it("should return 409 on idempotent retry (reward already exists)", async () => {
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
        id: "reward#donation-1",
        donorId: "donor-1",
        donationId: "donation-1",
        status: "AWARDED",
      };

      // First request: no existing reward, succeeds
      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({}); // GetItem reward (none existing)
      expectResponse({ Item: { userId: "donor-1", rewardPoints: 100, totalDonations: 5 } }); // GetItem profile
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);
      expect(result.statusCode).toBe(200);

      // Second request: same donationId, reward already exists → 409 (idempotent)
      // Reset mock responses for the retry
      mockResponses.length = 0;
      responseIndex = 0;

      expectResponse({ Item: donation }); // GetItem donation
      expectResponse({ Items: [pickup] }); // Query pickup
      expectResponse({ Item: existingReward }); // GetItem reward - existing AWARDED reward

      const retryResult = await processEvent(event);
      expect(retryResult.statusCode).toBe(409);
      expect(JSON.parse(retryResult.body).error).toBe("Reward already awarded for this donation");
    });

    it("should return 409 when transaction is cancelled (concurrent duplicate)", async () => {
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
      expectResponse({}); // GetItem reward (none existing - pre-check passes)
      expectResponse({ Item: profile }); // GetItem profile
      // TransactWrite throws TransactionCanceledException (concurrent duplicate)

      const txError = new Error("TransactionCanceledException") as Error & {
        cancellationReasons?: Array<{ Code?: string }>;
      };
      txError.name = "TransactionCanceledException";
      txError.cancellationReasons = [{ Code: "ConditionalCheckFailed" }];
      expectResponse(txError);

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Test",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toBe("Reward already awarded for this donation");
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
      expectResponse({}); // GetItem reward by deterministic id (none existing)
      expectResponse({ Item: profile }); // GetItem profile
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "awardRewardPoints",
          arguments: {
            donorId: "donor-1",
            donationId: "donation-1",
            points: 50,
            reason: "Self-awarded",
          },
        },
        {
          "cognito:groups": "DONOR", // Non-admin user
          sub: "donor-1",
          email: "donor@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "DONOR",
          sub: "donor-1", // Same as donation.donorId
          email: "donor@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "DONOR",
          sub: "donor-1", // Different from donation.donorId
          email: "donor@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-1",
          email: "shelter@example.com",
        }
      );

      const result = await processEvent(event);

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

      const event = createTestEvent(
        {
          operation: "checkRewardEligibility",
          arguments: {
            donationId: "donation-1",
          },
        },
        {
          "cognito:groups": "ADMIN",
          sub: "admin-1",
          email: "admin@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.eligible).toBe(true);
    });
  });
});
