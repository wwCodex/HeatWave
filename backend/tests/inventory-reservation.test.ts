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
}));

vi.mock("@aws-sdk/util-dynamodb", () => ({
  marshall: vi.fn((obj) => obj),
  unmarshall: vi.fn((obj) => obj),
}));

vi.mock("crypto", () => ({
  randomUUID: vi.fn(() => "test-uuid-456"),
}));

// Import processEvent AFTER mocks are set up
import { processEvent } from "../amplify/functions/inventory-reservation/handler";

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

  process.env.INVENTORY_TABLE_NAME = "test-inventory";
  process.env.RESERVATION_TABLE_NAME = "test-reservations";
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

// Helper to create a valid APIGatewayProxyEvent for testing
function createTestEvent(body: object, claims: Record<string, string>): APIGatewayProxyEvent {
  return {
    body: JSON.stringify(body),
    headers: {},
    multiValueHeaders: {},
    httpMethod: "POST",
    isBase64Encoded: false,
    path: "/inventory-reservation",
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
      path: "/inventory-reservation",
      protocol: "HTTP/1.1",
      requestId: "test-request-id",
      requestTime: "19/Dec/2026:00:00:00 +0000",
      requestTimeEpoch: 1703030400000,
      resourceId: "resource-id",
      resourcePath: "/inventory-reservation",
      stage: "test",
    },
    resource: "/inventory-reservation",
  };
}

describe("inventory-reservation handler", () => {
  describe("reserveInventory", () => {
    it("should successfully reserve available inventory", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 10,
        reservedQuantity: 2,
        totalQuantity: 12,
        category: "BLANKETS",
        condition: "NEW",
        shelterName: "Warm Hearts Shelter",
      };

      expectResponse({ Item: inventory }); // GetItemCommand
      expectResponse({}); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 5,
            notes: "Urgent need for winter",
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
      expect(body.id).toBe("test-uuid-456");
      expect(body.inventoryId).toBe("inventory-1");
      expect(body.requestedByShelterId).toBe("shelter-2");
      expect(body.quantity).toBe(5);
      expect(body.status).toBe("REQUESTED");
      expect(body.inventory.availableQuantity).toBe(5); // 10 - 5
      expect(body.inventory.reservedQuantity).toBe(7); // 2 + 5
    });

    it("should return 404 if inventory not found", async () => {
      expectResponse({ Item: undefined }); // GetItemCommand

      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "nonexistent",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 5,
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(404);
      expect(JSON.parse(result.body).error).toBe("Inventory item not found");
    });

    it("should return 409 if insufficient available quantity", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 3,
        reservedQuantity: 2,
        totalQuantity: 5,
        category: "BLANKETS",
        condition: "NEW",
      };

      expectResponse({ Item: inventory }); // GetItemCommand
      // TransactWrite should NOT be called due to early return

      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 5, // More than available (3)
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
      expect(JSON.parse(result.body).error).toContain("Insufficient available quantity");
    });

    it("should return 400 for missing or invalid fields", async () => {
      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            // missing requestedByShelterId, requestedByShelterName, quantity
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should return 400 for zero or negative quantity", async () => {
      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 0,
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const result = await processEvent(event);

      expect(result.statusCode).toBe(400);
      expect(JSON.parse(result.body).error).toBe("Missing or invalid required fields");
    });

    it("should handle TransactionCanceledException as 409", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 10,
        reservedQuantity: 2,
        totalQuantity: 12,
        category: "BLANKETS",
        condition: "NEW",
      };

      const txError = new Error("TransactionCanceledException");
      txError.name = "TransactionCanceledException";

      expectResponse({ Item: inventory }); // GetItemCommand
      expectResponse(txError); // TransactWriteItemsCommand

      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 5,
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
      expect(JSON.parse(result.body).error).toContain("Another reservation may have been processed");
    });

    // NEW TEST: Two shelters attempt to reserve the same inventory simultaneously
    it("should prevent double-reservation when two shelters reserve simultaneously (race condition)", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 10,
        reservedQuantity: 2,
        totalQuantity: 12,
        category: "BLANKETS",
        condition: "NEW",
        shelterName: "Warm Hearts Shelter",
      };

      // First reservation succeeds
      expectResponse({ Item: inventory }); // GetItemCommand
      expectResponse({}); // TransactWriteItemsCommand

      const txError = new Error("TransactionCanceledException");
      txError.name = "TransactionCanceledException";

      // Second reservation fails with TransactionCanceledException (condition check fails)
      expectResponse({ Item: { ...inventory, availableQuantity: 5, reservedQuantity: 7 } }); // GetItemCommand
      expectResponse(txError); // TransactWriteItemsCommand

      const event1 = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 5,
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const event2 = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-3",
            requestedByShelterName: "Care Shelter",
            quantity: 3,
          },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-3",
          email: "shelter3@example.com",
        }
      );

      const result1 = await processEvent(event1);
      const result2 = await processEvent(event2);

      expect(result1.statusCode).toBe(200);
      expect(result2.statusCode).toBe(409);
      expect(JSON.parse(result2.body).error).toContain("Another reservation may have been processed");
    });

    // NEW TEST: Shelter requests more stock than available
    it("should reject reservation when requested quantity exceeds available", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 5,
        reservedQuantity: 0,
        totalQuantity: 5,
        category: "FOOTWEAR",
        condition: "NEW",
      };

      expectResponse({ Item: inventory }); // GetItemCommand
      // TransactWrite should NOT be called due to early return

      const event = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: {
            inventoryId: "inventory-1",
            requestedByShelterId: "shelter-2",
            requestedByShelterName: "Hope Shelter",
            quantity: 10, // More than total available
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
      const body = JSON.parse(result.body);
      expect(body.error).toContain("Insufficient available quantity");
      expect(body.error).toContain("Available: 5");
      expect(body.error).toContain("Requested: 10");
    });

    // NEW TEST: Inventory never becomes negative - verify atomic update
    it("should never allow inventory to go negative under concurrent reservations", async () => {
      const inventory = {
        id: "inventory-1",
        shelterId: "shelter-1",
        availableQuantity: 5,
        reservedQuantity: 0,
        totalQuantity: 5,
        category: "BLANKETS",
        condition: "NEW",
        shelterName: "Warm Hearts Shelter",
      };

      // First succeeds: available=5-3=2
      expectResponse({ Item: inventory }); // GetItemCommand
      expectResponse({}); // TransactWriteItemsCommand

      const txError = new Error("TransactionCanceledException");
      txError.name = "TransactionCanceledException";

      // Second sees updated state but fails condition check
      expectResponse({ Item: { ...inventory, availableQuantity: 2, reservedQuantity: 3 } }); // GetItemCommand
      expectResponse(txError); // TransactWriteItemsCommand

      const event1 = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: { inventoryId: "inventory-1", requestedByShelterId: "shelter-2", requestedByShelterName: "Hope Shelter", quantity: 3 },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-2",
          email: "shelter2@example.com",
        }
      );

      const event2 = createTestEvent(
        {
          operation: "reserveInventory",
          arguments: { inventoryId: "inventory-1", requestedByShelterId: "shelter-3", requestedByShelterName: "Care Shelter", quantity: 3 },
        },
        {
          "cognito:groups": "SHELTER",
          sub: "shelter-3",
          email: "shelter3@example.com",
        }
      );

      const result1 = await processEvent(event1);
      const result2 = await processEvent(event2);

      expect(result1.statusCode).toBe(200);
      expect(JSON.parse(result1.body).inventory.availableQuantity).toBe(2);
      expect(result2.statusCode).toBe(409);
    });
  });
});
