import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
  type TransactWriteItem,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID } from "crypto";
import { randomInt } from "crypto";
import {
  extractAuthContext,
  requireVolunteerIdentity,
  requireShelterIdentity,
  type AuthenticatedUser,
  type AuthContext,
} from "../shared/auth";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });

const DELIVERY_TABLE = process.env.DELIVERY_TABLE_NAME!;
const RESERVATION_TABLE = process.env.RESERVATION_TABLE_NAME!;
const INVENTORY_TABLE = process.env.INVENTORY_TABLE_NAME!;
const AUDIT_TABLE = process.env.AUDIT_TABLE_NAME!;

interface ConfirmDeliveryArgs {
  deliveryId: string;
  otpCode: string;
  verificationPhotos: string[];
  verificationNotes: string;
  gpsCoordinates: { latitude: number; longitude: number };
}

interface DispatchDeliveryArgs {
  reservationId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
}

interface CompleteDeliveryArgs {
  deliveryId: string;
}

interface DeliveryItem {
  id: string;
  reservationId: string;
  inventoryId: string;
  fromShelterId: string;
  fromShelterName: string;
  toShelterId: string;
  toShelterName: string;
  volunteerId?: string;
  volunteerName?: string;
  volunteerPhone?: string;
  quantity: number;
  status: string;
  otpCode?: string;
  otpExpiresAt?: string;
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
  [key: string]: unknown;
}

interface InventoryItem {
  id: string;
  shelterId: string;
  shelterName: string;
  availableQuantity: number;
  reservedQuantity: number;
  [key: string]: unknown;
}

function generateOTP(): string {
  // Use cryptographically secure random integer
  return randomInt(100000, 999999).toString();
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

async function handleDispatchDelivery(
  args: DispatchDeliveryArgs,
  authUser: AuthenticatedUser
) {
  const { reservationId, volunteerId, volunteerName, volunteerPhone } = args;

  if (!reservationId || !volunteerId || !volunteerName || !volunteerPhone) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  // Authorization: verify the caller is the volunteer they claim to be
  const authContext: AuthContext = { user: authUser };
  const authCheck = requireVolunteerIdentity(authContext, volunteerId);
  if (authCheck.success === false) {
    return authCheck.error;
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

  if (reservation.status !== "CONFIRMED") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Reservation must be confirmed before dispatch. Current status: ${reservation.status}` }),
    };
  }

  const deliveryId = randomUUID();
  const now = new Date().toISOString();
  const otpCode = generateOTP();
  const otpExpiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const deliveryItem: DeliveryItem = {
    id: deliveryId,
    reservationId,
    inventoryId: reservation.inventoryId,
    fromShelterId: reservation.shelterId,
    fromShelterName: "",
    toShelterId: reservation.requestedByShelterId,
    toShelterName: reservation.requestedByShelterName,
    volunteerId,
    volunteerName,
    volunteerPhone,
    quantity: reservation.quantity,
    status: "DISPATCHED",
    dispatchedAt: now,
    otpCode,
    otpExpiresAt,
    createdAt: now,
    updatedAt: now,
  };

  // Get inventory to get fromShelterName
  const getInventoryResult = await ddb.send(
    new GetItemCommand({
      TableName: INVENTORY_TABLE,
      Key: marshall({ id: reservation.inventoryId }),
    })
  );

  if (getInventoryResult.Item) {
    const inventory = unmarshall(getInventoryResult.Item) as InventoryItem;
    deliveryItem.fromShelterName = inventory.shelterName || "Unknown Shelter";
  }

  const previousReservationState = { ...reservation };
  const updatedReservation = {
    ...reservation,
    status: "DISPATCHED",
    dispatchedAt: now,
    deliveryId,
    updatedAt: now,
  };

  const previousDeliveryState = {};
  const newDeliveryState = deliveryItem;

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Update reservation status - with condition to prevent concurrent dispatch
        {
          Update: {
            TableName: RESERVATION_TABLE,
            Key: marshall({ id: reservationId }),
            UpdateExpression:
              "SET #status = :status, dispatchedAt = :now, deliveryId = :deliveryId, updatedAt = :now",
            ConditionExpression: "#status = :confirmed",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "DISPATCHED",
              ":now": now,
              ":deliveryId": deliveryId,
              ":confirmed": "CONFIRMED",
            }),
          },
        },
        // Create delivery record
        {
          Put: {
            TableName: DELIVERY_TABLE,
            Item: marshall(deliveryItem),
            ConditionExpression: "attribute_not_exists(id)",
          },
        },
        // Audit event for delivery dispatched
        createAuditEvent(
          "DELIVERY_DISPATCHED",
          deliveryId,
          "DELIVERY",
          authUser.userId,
          "VOLUNTEER",
          previousDeliveryState,
          newDeliveryState,
          { reservationId, volunteerName }
        ),
        // Audit event for reservation status changed
        createAuditEvent(
          "INVENTORY_STATUS_CHANGED",
          reservationId,
          "INVENTORY_RESERVATION",
          authUser.userId,
          "VOLUNTEER",
          previousReservationState,
          updatedReservation,
          { deliveryId }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...deliveryItem,
      reservation: updatedReservation,
    }),
  };
}

async function handleConfirmDelivery(
  args: ConfirmDeliveryArgs,
  authUser: AuthenticatedUser
) {
  const { deliveryId, otpCode, verificationPhotos, verificationNotes, gpsCoordinates } = args;

  if (!deliveryId || !otpCode) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  const getDeliveryResult = await ddb.send(
    new GetItemCommand({
      TableName: DELIVERY_TABLE,
      Key: marshall({ id: deliveryId }),
    })
  );

  if (!getDeliveryResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Delivery not found" }) };
  }

  const delivery = unmarshall(getDeliveryResult.Item) as DeliveryItem;

  // Authorization: verify the caller is the receiving shelter
  const authContext: AuthContext = { user: authUser };
  const authCheck = requireShelterIdentity(authContext, delivery.toShelterId);
  if (authCheck.success === false) {
    return authCheck.error;
  }

  if (delivery.status !== "DISPATCHED" && delivery.status !== "EN_ROUTE" && delivery.status !== "ARRIVED") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Delivery cannot be confirmed. Current status: ${delivery.status}` }),
    };
  }

  // Verify OTP
  if (delivery.otpCode !== otpCode) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "Invalid OTP code" }),
    };
  }

  if (delivery.otpExpiresAt && new Date(delivery.otpExpiresAt) < new Date()) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "OTP code has expired" }),
    };
  }

  const now = new Date().toISOString();

  const previousDeliveryState = { ...delivery };
  const updatedDelivery = {
    ...delivery,
    status: "VERIFIED",
    verifiedAt: now,
    verificationPhotos,
    verificationNotes,
    gpsCoordinates,
    updatedAt: now,
  };

  // Get reservation to update
  const getReservationResult = await ddb.send(
    new GetItemCommand({
      TableName: RESERVATION_TABLE,
      Key: marshall({ id: delivery.reservationId }),
    })
  );

  if (!getReservationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Associated reservation not found" }) };
  }

  const reservation = unmarshall(getReservationResult.Item) as ReservationItem;

  const previousReservationState = { ...reservation };
  const updatedReservation = {
    ...reservation,
    status: "DELIVERED",
    deliveredAt: now,
    updatedAt: now,
  };

  // Get inventory to update available quantity
  const getInventoryResult = await ddb.send(
    new GetItemCommand({
      TableName: INVENTORY_TABLE,
      Key: marshall({ id: delivery.inventoryId }),
    })
  );

  const transactItems: TransactWriteItem[] = [
    // Update delivery status
    {
      Update: {
        TableName: DELIVERY_TABLE,
        Key: marshall({ id: deliveryId }),
        UpdateExpression:
          "SET #status = :status, verifiedAt = :now, verificationPhotos = :photos, verificationNotes = :notes, gpsCoordinates = :gps, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "VERIFIED",
          ":now": now,
          ":photos": verificationPhotos,
          ":notes": verificationNotes,
          ":gps": gpsCoordinates,
        }),
      },
    },
    // Update reservation status
    {
      Update: {
        TableName: RESERVATION_TABLE,
        Key: marshall({ id: delivery.reservationId }),
        UpdateExpression: "SET #status = :status, deliveredAt = :now, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "DELIVERED",
          ":now": now,
        }),
      },
    },
    // Audit event for delivery verified
    createAuditEvent(
      "DELIVERY_VERIFIED",
      deliveryId,
      "DELIVERY",
      authUser.userId,
      "SHELTER",
      previousDeliveryState,
      updatedDelivery,
      { reservationId: delivery.reservationId }
    ),
    // Audit event for reservation status changed
    createAuditEvent(
      "INVENTORY_STATUS_CHANGED",
      delivery.reservationId,
      "INVENTORY_RESERVATION",
      authUser.userId,
      "SHELTER",
      previousReservationState,
      updatedReservation,
      { deliveryId }
    ),
  ];

  if (getInventoryResult.Item) {
    const inventory = unmarshall(getInventoryResult.Item) as InventoryItem;

    // CRITICAL FIX: Add condition check to prevent reservedQuantity from going negative
    transactItems.push({
      Update: {
        TableName: INVENTORY_TABLE,
        Key: marshall({ id: delivery.inventoryId }),
        UpdateExpression: "SET reservedQuantity = :reserved, updatedAt = :now",
        ConditionExpression: "reservedQuantity >= :deliveryQty",
        ExpressionAttributeValues: marshall({
          ":reserved": inventory.reservedQuantity - delivery.quantity,
          ":now": now,
          ":deliveryQty": delivery.quantity,
        }),
      },
    } as const);
    transactItems.push(
      createAuditEvent(
        "INVENTORY_STATUS_CHANGED",
        delivery.inventoryId,
        "INVENTORY",
        authUser.userId,
        "SHELTER",
        { ...inventory, reservedQuantity: inventory.reservedQuantity },
        { ...inventory, reservedQuantity: inventory.reservedQuantity - delivery.quantity },
        { deliveryId, reservationId: delivery.reservationId }
      )
    );
  }

  await ddb.send(new TransactWriteItemsCommand({ TransactItems: transactItems }));

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...updatedDelivery,
      reservation: updatedReservation,
    }),
  };
}

async function handleCompleteDelivery(
  args: { deliveryId: string },
  authUser: AuthenticatedUser
) {
  const { deliveryId } = args;

  if (!deliveryId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing deliveryId" }) };
  }

  const getDeliveryResult = await ddb.send(
    new GetItemCommand({
      TableName: DELIVERY_TABLE,
      Key: marshall({ id: deliveryId }),
    })
  );

  if (!getDeliveryResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Delivery not found" }) };
  }

  const delivery = unmarshall(getDeliveryResult.Item) as DeliveryItem;

  // Authorization: verify the caller is the receiving shelter
  const authContext: AuthContext = { user: authUser };
  const authCheck = requireShelterIdentity(authContext, delivery.toShelterId);
  if (authCheck.success === false) {
    return authCheck.error;
  }

  if (delivery.status !== "VERIFIED") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Delivery must be verified before completion. Current status: ${delivery.status}` }),
    };
  }

  const now = new Date().toISOString();

  const previousDeliveryState = { ...delivery };
  const updatedDelivery = {
    ...delivery,
    status: "COMPLETED",
    completedAt: now,
    updatedAt: now,
  };

  // Get reservation to update
  const getReservationResult = await ddb.send(
    new GetItemCommand({
      TableName: RESERVATION_TABLE,
      Key: marshall({ id: delivery.reservationId }),
    })
  );

  let updatedReservation = null;
  if (getReservationResult.Item) {
    const reservation = unmarshall(getReservationResult.Item) as ReservationItem;
    updatedReservation = {
      ...reservation,
      status: "COMPLETED",
      completedAt: now,
      updatedAt: now,
    };
  }

  const transactItems = [
    // Update delivery status
    {
      Update: {
        TableName: DELIVERY_TABLE,
        Key: marshall({ id: deliveryId }),
        UpdateExpression: "SET #status = :status, completedAt = :now, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "COMPLETED",
          ":now": now,
        }),
      },
    },
    // Audit event for delivery completed
    createAuditEvent(
      "DELIVERY_COMPLETED",
      deliveryId,
      "DELIVERY",
      authUser.userId,
      "SHELTER",
      previousDeliveryState,
      updatedDelivery,
      { reservationId: delivery.reservationId }
    ),
  ];

  if (updatedReservation) {
    transactItems.push({
      Update: {
        TableName: RESERVATION_TABLE,
        Key: marshall({ id: delivery.reservationId }),
        UpdateExpression: "SET #status = :status, completedAt = :now, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "COMPLETED",
          ":now": now,
        }),
      },
    });
    transactItems.push(
      createAuditEvent(
        "INVENTORY_STATUS_CHANGED",
        delivery.reservationId,
        "INVENTORY_RESERVATION",
        authUser.userId,
        "SHELTER",
        { ...getReservationResult.Item, status: "DELIVERED" },
        updatedReservation,
        { deliveryId }
      )
    );
  }

  await ddb.send(new TransactWriteItemsCommand({ TransactItems: transactItems }));

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...updatedDelivery,
      reservation: updatedReservation,
    }),
  };
}

/**
 * Core request-processing logic, extracted for testability.
 * Takes only the API Gateway event and returns a guaranteed APIGatewayProxyResult.
 */
export async function processEvent(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  console.log("delivery-confirmation invoked", JSON.stringify(event, null, 2));

  try {
    // Extract authentication context
    const authContext = extractAuthContext(event);
    if (!authContext.user) {
      return authContext.error as APIGatewayProxyResult;
    }

    const body = JSON.parse(event.body || "{}") as Record<string, unknown>;
    const operation = (body.operation as string) || "confirmDelivery";
    const arguments_ = body.arguments as Record<string, unknown>;

    switch (operation) {
      case "dispatchDelivery":
        return await handleDispatchDelivery(arguments_ as unknown as DispatchDeliveryArgs, authContext.user);
      case "confirmDelivery":
        return await handleConfirmDelivery(arguments_ as unknown as ConfirmDeliveryArgs, authContext.user);
      case "completeDelivery":
        return await handleCompleteDelivery(arguments_ as unknown as CompleteDeliveryArgs, authContext.user);
      default:
        return {
          statusCode: 400,
          body: JSON.stringify({ error: `Unknown operation: ${operation}` }),
        };
    }
  } catch (error) {
    console.error("Error in delivery-confirmation:", error);

    if (error instanceof Error && error.name === "TransactionCanceledException") {
      return {
        statusCode: 409,
        body: JSON.stringify({
          error: "Operation failed due to concurrent modification. Please try again.",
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