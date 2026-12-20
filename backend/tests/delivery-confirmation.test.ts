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
  UpdateItemCommand: vi.fn().mockImplementation((args) => ({ __type: "UpdateItemCommand", ...args })),
  QueryCommand: vi.fn().mockImplementation((args) => ({ __type: "QueryCommand", ...args })),
}));

vi.mock("@aws-sdk/util-dynamodb", () => ({
  marshall: vi.fn((obj) => obj),
  unmarshall: vi.fn((obj) => obj),
}));

vi.mock("crypto", () => ({
  randomUUID: vi.fn(() => "test-uuid-789"),
  randomInt: vi.fn(() => 123456), // Return fixed OTP for tests
}));

// Import processEvent AFTER mocks are set up
import { processEvent } from "../amplify/functions/delivery-confirmation/handler";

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

  process.env.DELIVERY_TABLE_NAME = "test-deliveries";
  process.env.RESERVATION_TABLE_NAME = "test-reservations";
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

const volunteerProfile = {
  userId: "volunteer-1",
  email: "volunteer@example.com",
  role: "VOLUNTEER",
  shelterId: "shelter-1",
};

// Helper to create a valid APIGatewayProxyEvent for testing
function createTestEvent(body: object, claims: Record<string, string>) {
  return {
    body: JSON.stringify(body),
    headers: {},
    multiValueHeaders: {},
    httpMethod: "POST",
    isBase64Encoded: false,
    path: "/delivery",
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
      path: "/delivery",
      protocol: "HTTP/1.1",
      requestId: "test-request-id",
      requestTime: "19/Dec/2026:00:00:00 +0000",
      requestTimeEpoch: 1703030400000,
      resourceId: "resource-id",
      resourcePath: "/delivery",
      stage: "test",
    },
    resource: "/delivery",
  };
}

describe("delivery-confirmation handler", () => {
  describe("dispatchDelivery", () => {
    it("should successfully dispatch a confirmed reservation", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "CONFIRMED",
      };

      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        shelterName: "Warm Hearts Shelter",
        availableQuantity: 5,
        reservedQuantity: 5,
      };

      expectResponse({ Item: reservation }); // GetItemCommand reservation
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile
      expectResponse({ Item: inventory }); // GetItemCommand source inventory
      expectResponse({}); // GetItemCommand destination inventory (none exists yet)
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.id).toBe("test-uuid-789");
      expect(body.reservationId).toBe("reservation-1");
      expect(body.status).toBe("DISPATCHED");
      expect(body.otpCode).toBeDefined();
      expect(body.otpCode.length).toBe(6);
      expect(body.fromShelterName).toBe("Warm Hearts Shelter");
      expect(body.toShelterName).toBe("Hope Shelter");
    });

    it("should return 404 if reservation not found", async () => {
      expectResponse({ Item: undefined }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "nonexistent",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Reservation not found");
    });

    it("should return 409 if reservation not confirmed", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "REQUESTED", // Not confirmed
      };

      expectResponse({ Item: reservation }); // GetItemCommand reservation
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be confirmed before dispatch");
    });

    // NEW TEST: Two shelters attempt to reserve the same inventory simultaneously
    it("should prevent double-dispatch when two volunteers dispatch simultaneously (race condition)", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "CONFIRMED",
      };

      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        shelterName: "Warm Hearts Shelter",
        availableQuantity: 5,
        reservedQuantity: 5,
      };

      // First dispatch succeeds, second fails with TransactionCanceledException
      expectResponse({ Item: reservation }); // First GetItem reservation
      expectResponse({ Item: volunteerProfile }); // First GetItem volunteer profile
      expectResponse({ Item: inventory }); // First GetItem source inventory
      expectResponse({}); // First GetItem destination inventory (none exists yet)
      expectResponse({}); // First TransactWrite succeeds
      expectResponse({ Item: reservation }); // Second GetItem reservation (stale read: still CONFIRMED)
      expectResponse({ Item: volunteerProfile }); // Second GetItem volunteer profile
      expectResponse(createTxError()); // Second TransactWrite fails (conditional check)

      const event1 = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const event2 = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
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

      expect(result1.statusCode).toBe(200);
      expect(result2.statusCode).toBe(409);
      expect(JSON.parse(result2.body).error).toContain("concurrent modification");
    });

    // SECURITY FIX TESTS: Dispatch delivery authorization and concurrency
    it("should reject duplicate dispatch of same reservation (idempotency)", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "CONFIRMED",
      };

      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        shelterName: "Warm Hearts Shelter",
        availableQuantity: 5,
        reservedQuantity: 5,
      };

      // First dispatch succeeds
      expectResponse({ Item: reservation }); // GetItem reservation
      expectResponse({ Item: volunteerProfile }); // GetItem volunteer profile
      expectResponse({ Item: inventory }); // GetItem source inventory
      expectResponse({}); // GetItem destination inventory (none exists yet)
      expectResponse({}); // First TransactWrite succeeds

      // Second dispatch is rejected at the status check (reservation already DISPATCHED)
      expectResponse({ Item: { ...reservation, status: "DISPATCHED" } }); // GetItem reservation (updated status)
      expectResponse({ Item: volunteerProfile }); // GetItem volunteer profile

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result1 = await processEvent(event);
      const result2 = await processEvent(event);

      expect(result1.statusCode).toBe(200);
      expect(result2.statusCode).toBe(409);
      expect(JSON.parse(result2.body).error).toContain("must be confirmed before dispatch");
    });

    it("should reject dispatch when reservation is in REQUESTED status (not confirmed)", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "REQUESTED", // Not confirmed yet
      };

      expectResponse({ Item: reservation }); // GetItemCommand reservation
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be confirmed before dispatch");
    });

    it("should reject dispatch when reservation is already DISPATCHED", async () => {
      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        requestedByShelterName: "Hope Shelter",
        quantity: 5,
        status: "DISPATCHED", // Already dispatched
      };

      expectResponse({ Item: reservation }); // GetItemCommand reservation
      expectResponse({ Item: volunteerProfile }); // GetItemCommand volunteer profile

      const event = createTestEvent(
        {
          operation: "dispatchDelivery",
          arguments: {
            reservationId: "reservation-1",
            volunteerId: "volunteer-1",
            volunteerName: "Jane Volunteer",
            volunteerPhone: "555-1234",
          },
        },
        {
          "cognito:groups": "VOLUNTEER",
          sub: "volunteer-1",
          email: "volunteer@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be confirmed before dispatch");
    });
  });

  describe("confirmDelivery", () => {
    it("should successfully confirm delivery with valid OTP", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        destinationInventoryId: "dest-inventory-1",
        fromShelterId: "shelter-1",
        fromShelterName: "Warm Hearts Shelter",
        toShelterId: "shelter-2",
        toShelterName: "Hope Shelter",
        volunteerId: "volunteer-1",
        quantity: 5,
        status: "DISPATCHED",
        otpCode: "123456",
        otpExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };

      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        quantity: 5,
        status: "DISPATCHED",
      };

      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 5,
        reservedQuantity: 5,
      };

      expectResponse({ Item: delivery }); // GetItem delivery
      expectResponse({ Item: reservation }); // GetItem reservation
      expectResponse({ Item: inventory }); // GetItem inventory
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "confirmDelivery",
          arguments: {
            deliveryId: "delivery-1",
            otpCode: "123456",
            verificationPhotos: ["deliveries/delivery-1/photo1.jpg"],
            verificationNotes: "All items received in good condition",
            gpsCoordinates: { latitude: 47.6062, longitude: -122.3321 },
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.status).toBe("VERIFIED");
      expect(body.verifiedAt).toBeDefined();
      expect(body.reservation.status).toBe("DELIVERED");
    });

    it("should return 401 for invalid OTP", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "DISPATCHED",
        otpCode: "123456",
        otpExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };

      expectResponse({ Item: delivery }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "confirmDelivery",
          arguments: {
            deliveryId: "delivery-1",
            otpCode: "654321", // Wrong OTP
            verificationPhotos: [],
            verificationNotes: "",
            gpsCoordinates: { latitude: 0, longitude: 0 },
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(401);
      expect(JSON.parse(result.body).error).toBe("Invalid OTP code");
    });

    it("should return 401 for expired OTP", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "DISPATCHED",
        otpCode: "123456",
        otpExpiresAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(), // Expired
      };

      expectResponse({ Item: delivery }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "confirmDelivery",
          arguments: {
            deliveryId: "delivery-1",
            otpCode: "123456",
            verificationPhotos: [],
            verificationNotes: "",
            gpsCoordinates: { latitude: 0, longitude: 0 },
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(401);
      expect(JSON.parse(result.body).error).toBe("OTP code has expired");
    });

    it("should return 409 if delivery status invalid for confirmation", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "COMPLETED", // Already completed
        otpCode: "123456",
        otpExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };

      expectResponse({ Item: delivery }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "confirmDelivery",
          arguments: {
            deliveryId: "delivery-1",
            otpCode: "123456",
            verificationPhotos: [],
            verificationNotes: "",
            gpsCoordinates: { latitude: 0, longitude: 0 },
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("cannot be confirmed");
    });

    // NEW TEST: Shelter confirms delivery with incorrect OTP
    it("should reject confirmation with incorrect OTP code", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        fromShelterName: "Warm Hearts Shelter",
        toShelterId: "shelter-2",
        toShelterName: "Hope Shelter",
        volunteerId: "volunteer-1",
        quantity: 5,
        status: "DISPATCHED",
        otpCode: "123456",
        otpExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };

      expectResponse({ Item: delivery }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "confirmDelivery",
          arguments: {
            deliveryId: "delivery-1",
            otpCode: "000000", // Incorrect OTP
            verificationPhotos: [],
            verificationNotes: "",
            gpsCoordinates: { latitude: 47.6062, longitude: -122.3321 },
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(401);
      expect(JSON.parse(result.body).error).toBe("Invalid OTP code");
    });
  });

  describe("completeDelivery", () => {
    it("should successfully complete a verified delivery", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "VERIFIED",
      };

      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        quantity: 5,
        status: "DELIVERED",
      };

      expectResponse({ Item: delivery }); // GetItem delivery
      expectResponse({ Item: reservation }); // GetItem reservation
      expectResponse({}); // TransactWrite

      const event = createTestEvent(
        {
          operation: "completeDelivery",
          arguments: {
            deliveryId: "delivery-1",
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.status).toBe("COMPLETED");
      expect(body.completedAt).toBeDefined();
      expect(body.reservation.status).toBe("COMPLETED");
    });

    it("should return 409 if delivery not verified", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "DISPATCHED", // Not verified
      };

      expectResponse({ Item: delivery }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "completeDelivery",
          arguments: {
            deliveryId: "delivery-1",
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be verified before completion");
    });

    it("should return 409 if reservation is not DELIVERED", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "VERIFIED",
      };

      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        quantity: 5,
        status: "DISPATCHED", // Not yet DELIVERED
      };

      expectResponse({ Item: delivery }); // GetItem delivery
      expectResponse({ Item: reservation }); // GetItem reservation

      const event = createTestEvent(
        {
          operation: "completeDelivery",
          arguments: { deliveryId: "delivery-1" },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(409);
      expect(JSON.parse(result.body).error).toContain("must be delivered before completion");
    });

    it("should return 404 if associated reservation not found", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "VERIFIED",
      };

      expectResponse({ Item: delivery }); // GetItem delivery
      expectResponse({ Item: undefined }); // GetItem reservation

      const event = createTestEvent(
        {
          operation: "completeDelivery",
          arguments: { deliveryId: "delivery-1" },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Associated reservation not found");
    });

    // NEW TEST: Two concurrent completions of the same delivery
    it("should prevent concurrent double-completion of the same delivery", async () => {
      const delivery = {
        id: "delivery-1",
        reservationId: "reservation-1",
        inventoryId: "inventory-1",
        fromShelterId: "shelter-1",
        toShelterId: "shelter-2",
        quantity: 5,
        status: "VERIFIED",
      };

      const reservation = {
        id: "reservation-1",
        inventoryId: "inventory-1",
        shelterId: "shelter-1",
        requestedByShelterId: "shelter-2",
        quantity: 5,
        status: "DELIVERED",
      };

      // First completion succeeds
      expectResponse({ Item: delivery }); // GetItem delivery
      expectResponse({ Item: reservation }); // GetItem reservation
      expectResponse({}); // TransactWrite succeeds

      // Second completion: stale read sees VERIFIED/DELIVERED, but condition on delivery fails
      expectResponse({ Item: delivery }); // GetItem delivery (stale)
      expectResponse({ Item: reservation }); // GetItem reservation (stale)
      expectResponse(createTxError()); // TransactWrite fails

      const event1 = createTestEvent(
        { operation: "completeDelivery", arguments: { deliveryId: "delivery-1" } },
        { "cognito:groups": "SHELTER", sub: "shelter-2", email: "shelter2@example.com" }
      );

      const event2 = createTestEvent(
        { operation: "completeDelivery", arguments: { deliveryId: "delivery-1" } },
        { "cognito:groups": "SHELTER", sub: "shelter-2", email: "shelter2@example.com" }
      );

      const result1 = await processEvent(event1);
      const result2 = await processEvent(event2);

      expect(result1.statusCode).toBe(200);
      expect(result2.statusCode).toBe(409);
      expect(JSON.parse(result2.body).error).toContain("concurrent modification");
    });
  });
});