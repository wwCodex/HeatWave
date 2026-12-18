import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID } from "crypto";
import {
  extractAuthContext,
  requireShelterIdentity,
  AuthenticatedUser,
} from "../shared/auth";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });

const INVENTORY_TABLE = process.env.INVENTORY_TABLE_NAME!;
const RESERVATION_TABLE = process.env.RESERVATION_TABLE_NAME!;
const AUDIT_TABLE = process.env.AUDIT_TABLE_NAME!;

interface ReserveInventoryArgs {
  inventoryId: string;
  requestedByShelterId: string;
  requestedByShelterName: string;
  quantity: number;
  notes?: string;
}

interface InventoryItem {
  id: string;
  shelterId: string;
  availableQuantity: number;
  reservedQuantity: number;
  totalQuantity: number;
  category: string;
  condition: string;
  shelterName?: string;
  [key: string]: unknown;
}

function createAuditEvent(
  eventType: string,
  entityId: string,
  entityType: string,
  userId: string,
  userRole: string,
  previousState: Record<string, unknown>,
  newState: Record<string, unknown>,
  metadata: Record<string, unknown> = {}
) {
  return {
    Put: {
      TableName: AUDIT_TABLE,
      Item: marshall({
        id: randomUUID(),
        eventType,
        entityId,
        entityType,
        userId,
        userRole,
        previousState,
        newState,
        metadata,
        timestamp: new Date().toISOString(),
      }),
    },
  };
}

async function handleReserveInventory(
  args: ReserveInventoryArgs,
  authUser: AuthenticatedUser
) {
  const { inventoryId, requestedByShelterId, requestedByShelterName, quantity, notes } = args;

  if (!inventoryId || !requestedByShelterId || !requestedByShelterName || !quantity || quantity <= 0) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing or invalid required fields" }) };
  }

  // Authorization: verify the caller is the shelter they claim to be
  const authCheck = requireShelterIdentity({ user: authUser, error: undefined }, requestedByShelterId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  const getInventoryResult = await ddb.send(
    new GetItemCommand({
      TableName: INVENTORY_TABLE,
      Key: marshall({ id: inventoryId }),
    })
  );

  if (!getInventoryResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Inventory item not found" }) };
  }

  const inventory = unmarshall(getInventoryResult.Item) as InventoryItem;

  // Check if enough available quantity
  if (inventory.availableQuantity < quantity) {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Insufficient available quantity. Available: ${inventory.availableQuantity}, Requested: ${quantity}`,
      }),
    };
  }

  const reservationId = randomUUID();
  const now = new Date().toISOString();

  const reservationItem = {
    id: reservationId,
    inventoryId,
    shelterId: inventory.shelterId, // The shelter that owns the inventory
    requestedByShelterId,
    requestedByShelterName,
    quantity,
    status: "REQUESTED",
    requestedAt: now,
    notes: notes || "",
    createdAt: now,
    updatedAt: now,
  };

  const previousInventoryState = { ...inventory };
  const updatedInventory = {
    ...inventory,
    availableQuantity: inventory.availableQuantity - quantity,
    reservedQuantity: inventory.reservedQuantity + quantity,
    updatedAt: now,
  };

  const previousReservationState = {};
  const newReservationState = reservationItem;

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Update inventory available/reserved quantities (conditional on sufficient stock)
        {
          Update: {
            TableName: INVENTORY_TABLE,
            Key: marshall({ id: inventoryId }),
            UpdateExpression:
              "SET availableQuantity = :avail, reservedQuantity = :reserved, updatedAt = :now",
            ConditionExpression: "availableQuantity >= :requestedQty",
            ExpressionAttributeValues: marshall({
              ":avail": inventory.availableQuantity - quantity,
              ":reserved": inventory.reservedQuantity + quantity,
              ":now": now,
              ":requestedQty": quantity,
            }),
          },
        },
        // Create reservation record
        {
          Put: {
            TableName: RESERVATION_TABLE,
            Item: marshall(reservationItem),
            ConditionExpression: "attribute_not_exists(id)",
          },
        },
        // Audit event for inventory reserved
        createAuditEvent(
          "INVENTORY_RESERVED",
          inventoryId,
          "INVENTORY",
          authUser.userId,
          "SHELTER",
          previousInventoryState,
          updatedInventory,
          { reservationId, requestedByShelterName, quantity }
        ),
        // Audit event for reservation created
        createAuditEvent(
          "INVENTORY_RESERVED",
          reservationId,
          "INVENTORY_RESERVATION",
          authUser.userId,
          "SHELTER",
          previousReservationState,
          newReservationState,
          { inventoryId, quantity }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...reservationItem,
      inventory: updatedInventory,
    }),
  };
}

export const handler: APIGatewayProxyHandler = async (event) => {
  console.log("inventory-reservation invoked", JSON.stringify(event, null, 2));

  try {
    // Extract authentication context
    const authContext = extractAuthContext(event);
    if (!authContext.user) {
      return authContext.error as { statusCode: number; body: string };
    }

    const body = JSON.parse(event.body || "{}") as Record<string, unknown>;
    const operation = (body.operation as string) || "reserveInventory";
    const arguments_ = body.arguments as Record<string, unknown>;

    switch (operation) {
      case "reserveInventory":
        return await handleReserveInventory(arguments_ as unknown as ReserveInventoryArgs, authContext.user);
      default:
        return {
          statusCode: 400,
          body: JSON.stringify({ error: `Unknown operation: ${operation}` }),
        };
    }
  } catch (error) {
    console.error("Error in inventory-reservation:", error);

    if (error instanceof Error && error.name === "TransactionCanceledException") {
      return {
        statusCode: 409,
        body: JSON.stringify({
          error: "Insufficient inventory available. Another reservation may have been processed.",
        }),
      };
    }

    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Internal server error" }),
    };
  }
};