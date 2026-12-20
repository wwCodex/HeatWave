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
  UpdateItemCommand: vi.fn().mockImplementation((args) => ({ __type: "UpdateItemCommand", ...args })),
}));

vi.mock("@aws-sdk/util-dynamodb", () => ({
  marshall: vi.fn((obj) => obj),
  unmarshall: vi.fn((obj) => obj),
}));

vi.mock("crypto", () => ({
  randomUUID: vi.fn(() => "test-uuid-123"),
  randomInt: vi.fn(() => 123456),
  createHash: vi.fn(() => ({
    update: vi.fn().mockReturnThis(),
    digest: vi.fn(() => "mocked-digest"),
  })),
}));

// Import processEvent AFTER mocks are set up
import { processEvent } from "../amplify/functions/donation-matching/handler";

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

  process.env.TABLE_NAME = "test-donations";
  process.env.USER_PROFILE_TABLE_NAME = "test-user-profiles";
  process.env.PICKUP_TABLE_NAME = "test-pickups";
  process.env.INVENTORY_TABLE_NAME = "test-inventory";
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
    path: "/donation-matching",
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
      path: "/donation-matching",
      protocol: "HTTP/1.1",
      requestId: "test-request-id",
      requestTime: "19/Dec/2026:00:00:00 +0000",
      requestTimeEpoch: 1703030400000,
      resourceId: "resource-id",
      resourcePath: "/donation-matching",
      stage: "test",
    },
    resource: "/donation-matching",
  };
}

const volunteerClaims = {
  "cognito:groups": "VOLUNTEER",
  sub: "volunteer-1",
  email: "volunteer@example.com",
};

const donorClaims = {
  "cognito:groups": "DONOR",
  sub: "donor-1",
  email: "donor@example.com",
};

const volunteerProfile = {
  userId: "volunteer-1",
  email: "volunteer@example.com",
  role: "VOLUNTEER",
  shelterId: "shelter-1",
  rewardPoints: 0,
  totalDonations: 0,
};

const shelterProfile = {
  userId: "shelter-1",
  email: "shelter@example.com",
  role: "SHELTER",
  shelterName: "Test Shelter",
  isActive: true,
};

describe("donation-matching handler", () => {
  describe("claimPickup", () => {
    it("should successfully claim an available donation", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "AVAILABLE",
        category: "CLOTHING",
        condition: "GOOD",
        quantity: 5,
        donorName: "John Donor",
      };

      expectResponse({ Item: donation }); // GetItemCommand
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.id).toBe("test-uuid-123");
      expect(body.donationId).toBe("donation-1");
      expect(body.volunteerId).toBe("volunteer-1");
      expect(body.status).toBe("ASSIGNED");
      expect(body.otpCode).toBeDefined();
      expect(body.otpCode.length).toBe(6);
    });

    it("should return 404 if donation not found", async () => {
      expectResponse({ Item: undefined }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "nonexistent",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Donation not found");
    });

    it("should return 409 if donation already claimed", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "CLAIMED",
        claimedBy: "other-volunteer",
        category: "CLOTHING",
        condition: "GOOD",
        quantity: 5,
      };

      expectResponse({ Item: donation }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      // Handler checks status first, so error mentions current status
      expect(JSON.parse(result.body).error).toContain("cannot be claimed");
    });

    it("should return 409 if donation status not claimable", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "COMPLETED",
        category: "CLOTHING",
        condition: "GOOD",
        quantity: 5,
      };

      expectResponse({ Item: donation }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("cannot be claimed");
    });

    it("should return 400 for missing required fields", async () => {
      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            // missing volunteerId, volunteerName, volunteerPhone
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing required fields");
    });

    it("should handle TransactionCanceledException as 409 (concurrent claim)", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "AVAILABLE",
        category: "CLOTHING",
        condition: "GOOD",
        quantity: 5,
      };

      expectResponse({ Item: donation }); // GetItemCommand
      expectResponse(createTxError()); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      // Handler returns generic concurrent modification error
      expect(JSON.parse(result.body).error).toContain("concurrent modification");
    });

    // NEW TEST: Two volunteers attempt to claim the same pickup simultaneously
    it("should prevent double-claim when two volunteers claim simultaneously (race condition)", async () => {
      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "AVAILABLE",
        category: "CLOTHING",
        condition: "GOOD",
        quantity: 5,
      };

      // First call succeeds
      expectResponse({ Item: donation }); // GetItemCommand
      expectResponse({}); // TransactWriteItemsCommand

      // Second call fails with TransactionCanceledException (condition check fails)
      expectResponse({ Item: donation }); // GetItemCommand
      expectResponse(createTxError()); // TransactWriteItemsCommand

      const event1 = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        volunteerClaims
      );

      const event2 = createTestEvent(
        {
          operation: "claimPickup",
          arguments: {
            donationId: "donation-1",
            volunteerId: "volunteer-2",
            volunteerName: "Bob Volunteer",
            volunteerPhone: "555-5678",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-2",
          email: "volunteer2@example.com",
        }
      );

      const result1 = await processEvent(event1);
      const result2 = await processEvent(event2);

      // First should succeed
      expect(result1.statusCode).toBe(200);
      // Second should fail with 409
      expect(result2.statusCode).toBe(409);
      // Handler returns generic concurrent modification error
      expect(JSON.parse(result2.body).error).toContain("concurrent modification");
    });
  });

  describe("verifyPickupOTP", () => {
    it("should verify a valid OTP and mark the pickup verified", async () => {
      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        volunteerId: "volunteer-1",
        status: "ARRIVED",
        otpCode: "123456",
        otpVerified: false,
      };

      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "CLAIMED",
      };

      expectResponse({ Item: pickup }); // GetItemCommand pickup
      expectResponse({ Item: donation }); // GetItemCommand donation
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "verifyPickupOTP",
          arguments: {
            pickupId: "pickup-1",
            otpCode: "123456",
          },
        },
        donorClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.otpVerified).toBe(true);
    });

    it("should return 409 if pickup has not arrived", async () => {
      const pickup = {
        id: "pickup-1",
        donationId: "donation-1",
        volunteerId: "volunteer-1",
        status: "ASSIGNED",
        otpCode: "123456",
      };

      const donation = {
        id: "donation-1",
        donorId: "donor-1",
        status: "CLAIMED",
      };

      expectResponse({ Item: pickup }); // GetItemCommand pickup
      expectResponse({ Item: donation }); // GetItemCommand donation

      const event = createTestEvent(
        {
          operation: "verifyPickupOTP",
          arguments: {
            pickupId: "pickup-1",
            otpCode: "123456",
          },
        },
        donorClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
    });
  });

  describe("submitPickupCollection", () => {
    const pickup = {
      id: "pickup-1",
      donationId: "donation-1",
      volunteerId: "volunteer-1",
      status: "ARRIVED",
      otpVerified: true,
      otpCode: "123456",
    };

    const donation = {
      id: "donation-1",
      donorId: "donor-1",
      donorName: "John Donor",
      status: "CLAIMED",
      category: "CLOTHING",
      subCategory: "Winter Coats",
      condition: "GOOD",
      ageGroup: "ADULT",
      size: "M",
      quantity: 5,
    };

    it("should successfully submit collection and create inventory", async () => {
      expectResponse({ Item: pickup }); // GetItemCommand pickup
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile
      expectResponse({ Item: donation }); // GetItemCommand donation
      expectResponse({ Item: shelterProfile }); // GetItemCommand shelter profile
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: { CLOTHING: { M: 5 } },
            acceptedQuantities: { CLOTHING: { M: 4 } },
            rejectedQuantities: { CLOTHING: { M: 1 } },
            rejectionReasons: ["Stained"],
            inspectionNotes: "Good condition overall",
            inspectionPhotos: ["pickups/pickup-1/photo1.jpg"],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.status).toBe("INSPECTION_COMPLETE");
      expect(body.acceptedQuantities).toEqual({ CLOTHING: { M: 4 } });
      expect(body.rejectedQuantities).toEqual({ CLOTHING: { M: 1 } });
      expect(body.donation.status).toBe("INSPECTED");

      // Deterministic inventory id from createHash mock ("mocked-digest")
      const lastCall = mockDdbSend.mock.calls[mockDdbSend.mock.calls.length - 1][0];
      const inventoryPut = lastCall.TransactItems.find(
        (item: any) => item.Put?.Item?.id === "inventory#mocked-digest"
      );
      expect(inventoryPut).toBeDefined();
      expect(inventoryPut.Put.Item.shelterId).toBe("shelter-1");
    });

    it("should return 404 if pickup not found", async () => {
      expectResponse({ Item: undefined }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "nonexistent",
            collectedQuantities: {},
            acceptedQuantities: {},
            rejectedQuantities: {},
            rejectionReasons: [],
            inspectionNotes: "",
            inspectionPhotos: [],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Pickup not found");
    });

    it("should return 409 if pickup handoff is not verified", async () => {
      const unverifiedPickup = { ...pickup, status: "CANCELLED", otpVerified: false };

      expectResponse({ Item: unverifiedPickup }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: {},
            acceptedQuantities: {},
            rejectedQuantities: {},
            rejectionReasons: [],
            inspectionNotes: "",
            inspectionPhotos: [],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("Pickup handoff must be verified before collection");
    });

    it("should return 403 when the volunteer has no shelter affiliation", async () => {
      const noShelterProfile = { ...volunteerProfile, shelterId: undefined };

      expectResponse({ Item: pickup }); // GetItemCommand pickup
      expectResponse({ Item: noShelterProfile }); // GetItemCommand volunteer profile (no shelterId)

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: { CLOTHING: { M: 5 } },
            acceptedQuantities: { CLOTHING: { M: 4 } },
            rejectedQuantities: { CLOTHING: { M: 1 } },
            rejectionReasons: ["Stained"],
            inspectionNotes: "Good condition overall",
            inspectionPhotos: ["pickups/pickup-1/photo1.jpg"],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(403);
      expect(JSON.parse(result.body).error).toContain("no shelter affiliation");
    });

    // UPDATED TEST: duplicate submission is idempotent replay (200), not a 409 error
    it("should replay a completed collection idempotently (200 instead of 409)", async () => {
      const completedPickup = { ...pickup, status: "INSPECTION_COMPLETE" };
      const inspectedDonation = { ...donation, status: "INSPECTED" };

      // First submission succeeds
      expectResponse({ Item: pickup }); // GetItemCommand pickup
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile
      expectResponse({ Item: donation }); // GetItemCommand donation
      expectResponse({ Item: shelterProfile }); // GetItemCommand shelter profile
      expectResponse({}); // TransactWriteItemsCommand

      // Replay: pickup is already INSPECTION_COMPLETE -> short-circuit with 200
      expectResponse({ Item: completedPickup }); // GetItemCommand pickup
      expectResponse({ Item: inspectedDonation }); // GetItemCommand donation

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: { CLOTHING: { M: 5 } },
            acceptedQuantities: { CLOTHING: { M: 4 } },
            rejectedQuantities: { CLOTHING: { M: 1 } },
            rejectionReasons: ["Stained"],
            inspectionNotes: "Good condition overall",
            inspectionPhotos: ["pickups/pickup-1/photo1.jpg"],
          },
        },
        volunteerClaims
      );

      const result1 = await processEvent(event);
      const result2 = await processEvent(event);

      expect(result1.statusCode).toBe(200);
      expect(result2.statusCode).toBe(200);
      const body2 = JSON.parse(result2.body);
      expect(body2.donation.status).toBe("INSPECTED");
    });

    // UPDATED TEST: pickup must be ARRIVED (not ASSIGNED) for collection
    it("should reject collection when pickup has not arrived", async () => {
      const notArrivedPickup = { ...pickup, status: "ASSIGNED", otpVerified: false };

      expectResponse({ Item: notArrivedPickup }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: { CLOTHING: { M: 5 } },
            acceptedQuantities: { CLOTHING: { M: 4 } },
            rejectedQuantities: { CLOTHING: { M: 1 } },
            rejectionReasons: ["Stained"],
            inspectionNotes: "Good condition overall",
            inspectionPhotos: ["pickups/pickup-1/photo1.jpg"],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
    });

    it("should handle partial acceptance during inspection", async () => {
      const partialPickup = { ...pickup };
      const partialDonation = { ...donation, quantity: 10 };

      expectResponse({ Item: partialPickup }); // GetItemCommand
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile
      expectResponse({ Item: partialDonation }); // GetItemCommand donation
      expectResponse({ Item: shelterProfile }); // GetItemCommand shelter profile
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "submitPickupCollection",
          arguments: {
            pickupId: "pickup-1",
            collectedQuantities: { CLOTHING: { M: 10 } },
            acceptedQuantities: { CLOTHING: { M: 7 } }, // Only 7 accepted
            rejectedQuantities: { CLOTHING: { M: 3 } }, // 3 rejected
            rejectionReasons: ["Stained", "Torn", "Wrong size"],
            inspectionNotes: "Partial acceptance - some items damaged",
            inspectionPhotos: ["pickups/pickup-1/photo1.jpg"],
          },
        },
        volunteerClaims
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.acceptedQuantities).toEqual({ CLOTHING: { M: 7 } });
      expect(body.rejectedQuantities).toEqual({ CLOTHING: { M: 3 } });
      expect(body.rejectionReasons).toEqual(["Stained", "Torn", "Wrong size"]);
      expect(body.donation.status).toBe("INSPECTED");
      expect(body.donation.actualQuantities.acceptedQuantities).toEqual({ CLOTHING: { M: 7 } });
      expect(body.donation.actualQuantities.rejectedQuantities).toEqual({ CLOTHING: { M: 3 } });
    });
  });
});
