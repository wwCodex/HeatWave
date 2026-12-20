import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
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
  type AuthContext,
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

interface ConfirmReservationArgs {
  reservationId: string;
  shelterId: string;
}

interface RejectReservationArgs {
  reservationId: string;
  shelterId: string;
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

interface ReservationItem {
  id: string;
  inventoryId: string;
  shelterId: string;
  requestedByShelterId: string;
  requestedByShelterName: string;
  quantity: number;
  status: string;
  requestedAt?: string;
  confirmedAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  deliveryId?: string;
  otpCode?: string;
  otpExpiresAt?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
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
        // Update inventory available/reserved quantities atomically (relative increments).
        // Using reservedQuantity = reservedQuantity + :qty and
        // availableQuantity = availableQuantity - :qty applies the math to the current stored
        // value at execution time, not to a value read earlier. This eliminates lost-update races
        // between concurrent reservations: two reservations can both pass the condition and each
        // will correctly decrement the running availableQuantity. The condition
        // availableQuantity >= :requestedQty prevents overselling.
        {
          Update: {
            TableName: INVENTORY_TABLE,
            Key: marshall({ id: inventoryId }),
            UpdateExpression:
              "SET reservedQuantity = reservedQuantity + :qty, availableQuantity = availableQuantity - :qty, updatedAt = :now",
            ConditionExpression: "availableQuantity >= :requestedQty",
            ExpressionAttributeValues: marshall({
              ":qty": quantity,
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

async function handleConfirmReservation(
  args: ConfirmReservationArgs,
  authUser: AuthenticatedUser
) {
  const { reservationId, shelterId } = args;

  if (!reservationId || !shelterId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  // Authorization: source shelter (inventory owner) or ADMIN
  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireShelterIdentity(authContext, shelterId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  const getReservationResult = await ddb.send(
    new GetItemCommand({
      TableName: RESERVATION_TABLE,
      Key: marshall({ id: reservationId }),
    })
  );

  if (!getReservationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Reservation not found" }) };
  }

  const reservation = unmarshall(getReservationResult.Item) as ReservationItem;

  // Preserve distinction: only the source/inventory-owning shelter may confirm
  if (reservation.shelterId !== shelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Only the source shelter can confirm this reservation" }),
    };
  }

  if (reservation.status !== "REQUESTED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Reservation cannot be confirmed. Current status: ${reservation.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousReservationState = { ...reservation };
  const updatedReservation = {
    ...reservation,
    status: "CONFIRMED",
    confirmedAt: now,
    updatedAt: now,
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: RESERVATION_TABLE,
            Key: marshall({ id: reservationId }),
            UpdateExpression: "SET #status = :status, confirmedAt = :now, updatedAt = :now",
            ConditionExpression: "#status = :requested",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "CONFIRMED",
              ":now": now,
              ":requested": "REQUESTED",
            }),
          },
        },
        // Audit event for reservation confirmed
        createAuditEvent(
          "RESERVATION_CONFIRMED",
          reservationId,
          "INVENTORY_RESERVATION",
          authUser.userId,
          "SHELTER",
          previousReservationState,
          updatedReservation,
          { inventoryId: reservation.inventoryId, quantity: reservation.quantity }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedReservation),
  };
}

async function handleRejectReservation(
  args: RejectReservationArgs,
  authUser: AuthenticatedUser
) {
  const { reservationId, shelterId } = args;

  if (!reservationId || !shelterId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireShelterIdentity(authContext, shelterId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  const getReservationResult = await ddb.send(
    new GetItemCommand({
      TableName: RESERVATION_TABLE,
      Key: marshall({ id: reservationId }),
    })
  );

  if (!getReservationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Reservation not found" }) };
  }

  const reservation = unmarshall(getReservationResult.Item) as ReservationItem;

  if (reservation.shelterId !== shelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Only the source shelter can reject this reservation" }),
    };
  }

  if (reservation.status !== "REQUESTED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Reservation cannot be rejected. Current status: ${reservation.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousReservationState = { ...reservation };
  const updatedReservation = {
    ...reservation,
    status: "REJECTED",
    updatedAt: now,
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: RESERVATION_TABLE,
            Key: marshall({ id: reservationId }),
            UpdateExpression: "SET #status = :status, updatedAt = :now",
            ConditionExpression: "#status = :requested",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "REJECTED",
              ":now": now,
              ":requested": "REQUESTED",
            }),
          },
        },
        // Release reserved stock atomically: decrease reservedQuantity and restore
        // availableQuantity. Condition reservedQuantity >= :reservedQty guards against
        // releasing more than was reserved and against duplicate/replay releases.
        {
          Update: {
            TableName: INVENTORY_TABLE,
            Key: marshall({ id: reservation.inventoryId }),
            UpdateExpression:
              "SET reservedQuantity = reservedQuantity - :qty, availableQuantity = availableQuantity + :qty, updatedAt = :now",
            ConditionExpression: "reservedQuantity >= :reservedQty",
            ExpressionAttributeValues: marshall({
              ":qty": reservation.quantity,
              ":reservedQty": reservation.quantity,
              ":now": now,
            }),
          },
        },
        // Audit event for reservation rejected
        createAuditEvent(
          "RESERVATION_REJECTED",
          reservationId,
          "INVENTORY_RESERVATION",
          authUser.userId,
          "SHELTER",
          previousReservationState,
          updatedReservation,
          { inventoryId: reservation.inventoryId, quantity: reservation.quantity }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedReservation),
  };
}

/**
 * Core request-processing logic, extracted for testability.
 * Takes only the API Gateway event and returns a guaranteed APIGatewayProxyResult.
 */
export async function processEvent(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  console.log("inventory-reservation invoked", JSON.stringify(event, null, 2));

  try {
    // Extract authentication context
    const authContext = extractAuthContext(event);
    if (!authContext.user) {
      return authContext.error as APIGatewayProxyResult;
    }

    const body = JSON.parse(event.body || "{}") as Record<string, unknown>;
    const operation = (body.operation as string) || "reserveInventory";
    const arguments_ = body.arguments as Record<string, unknown>;

    switch (operation) {
      case "reserveInventory":
        return await handleReserveInventory(arguments_ as unknown as ReserveInventoryArgs, authContext.user);
      case "confirmReservation":
        return await handleConfirmReservation(arguments_ as unknown as ConfirmReservationArgs, authContext.user);
      case "rejectReservation":
        return await handleRejectReservation(arguments_ as unknown as RejectReservationArgs, authContext.user);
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
}

/**
 * AWS Lambda entry point - compatible with Amplify/AWS Lambda runtime.
 * Delegates to processEvent for the actual logic.
 */
export const handler: APIGatewayProxyHandler = async (event, _context, _callback) => {
  return await processEvent(event);
};