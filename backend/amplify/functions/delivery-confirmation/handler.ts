import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
  UpdateItemCommand,
  QueryCommand,
  type TransactWriteItem,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID, createHash } from "crypto";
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
const USER_PROFILE_TABLE = process.env.USER_PROFILE_TABLE_NAME!;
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

interface MarkEnRouteArgs {
  deliveryId: string;
  volunteerId: string;
}

interface MarkArrivedArgs {
  deliveryId: string;
  volunteerId: string;
}

interface DeliveryItem {
  id: string;
  reservationId: string;
  inventoryId: string;
  fromShelterId: string;
  fromShelterName: string;
  toShelterId: string;
  toShelterName: string;
  // Server-trusted reference to the destination shelter's inventory record.
  // Resolved at dispatch time and credited at confirmation time.
  // Never supplied by the client.
  destinationInventoryId?: string;
  volunteerId?: string;
  volunteerName?: string;
  volunteerPhone?: string;
  quantity: number;
  status: string;
  otpCode?: string;
  otpExpiresAt?: string;
  otpAttempts?: number;
  otpLockedUntil?: string;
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

interface UserProfileItem {
  userId: string;
  email: string;
  role: string;
  shelterId?: string;
  [key: string]: unknown;
}

interface InventoryItem {
  id: string;
  shelterId: string;
  shelterName: string;
  donationId: string;
  availableQuantity: number;
  reservedQuantity: number;
  totalQuantity: number;
  category: string;
  subCategory?: string;
  condition: string;
  ageGroup?: string;
  size?: string;
  unit?: string;
  [key: string]: unknown;
}

function generateOTP(): string {
  // Use cryptographically secure random integer
  return randomInt(100000, 999999).toString();
}

// Sentinel for missing optional variant attributes. Encoded in base64url, the
// null bytes cannot collide with any legitimate inventory value (UUIDs, enums,
// short strings), so missing and present attributes are always distinguished.
const MISSING = "\u0000missing\u0000";

function encodeIdComponent(value: string | undefined): string {
  const raw = value === undefined || value === null ? MISSING : String(value);
  return Buffer.from(raw, "utf8").toString("base64url").replace(/=+$/, "");
}

// Builds a deterministic destination inventory ID from the complete natural key.
// Concurrent dispatches for the same variant converge on the same ID, so the
// Put condition attribute_not_exists(id) serializes creation instead of
// producing duplicate logical records.
function buildDestinationInventoryId(parts: {
  donationId: string;
  shelterId: string;
  size?: string;
  condition: string;
  ageGroup?: string;
  subCategory?: string;
}): string {
  const encoded = [
    encodeIdComponent(parts.donationId),
    encodeIdComponent(parts.shelterId),
    encodeIdComponent(parts.size),
    encodeIdComponent(parts.condition),
    encodeIdComponent(parts.ageGroup),
    encodeIdComponent(parts.subCategory),
  ].join("~");

  // DynamoDB string attributes are large, but keep IDs bounded. Fall back to a
  // stable SHA-256 hash when the canonical key is unexpectedly long.
  if (encoded.length > 200) {
    return `dest#${createHash("sha256").update(encoded).digest("hex")}`;
  }
  return `dest#${encoded}`;
}

// True only when two inventory records represent the exact same variant:
// same shelter, donation, size, condition, age group, and sub-category.
// Missing optional attributes match only other missing attributes, so distinct
// variants never merge.
function inventoryVariantMatches(
  existing: InventoryItem,
  source: InventoryItem,
  destinationShelterId: string,
): boolean {
  return (
    existing.shelterId === destinationShelterId &&
    existing.donationId === source.donationId &&
    existing.size === source.size &&
    existing.condition === source.condition &&
    existing.ageGroup === source.ageGroup &&
    existing.subCategory === source.subCategory
  );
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

  // Authorization: verify the volunteer is affiliated with the source shelter.
  // profile.shelterId is server-stored (not client-supplied). Missing or invalid
  // affiliation is denied fail-closed; client-supplied IDs never establish auth.
  const getVolunteerProfileResult = await ddb.send(
    new GetItemCommand({
      TableName: USER_PROFILE_TABLE,
      Key: marshall({ userId: authUser.userId }),
    })
  );
  const volunteerProfile = getVolunteerProfileResult.Item ? unmarshall(getVolunteerProfileResult.Item) : null;
  if (!volunteerProfile?.shelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Volunteer has no shelter affiliation" }),
    };
  }
  // ADMIN exception is explicit: an administrator may dispatch any delivery.
  if (!authUser.isAdmin && volunteerProfile.shelterId !== reservation.shelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Volunteer not affiliated with this shelter" }),
    };
  }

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

  // Resolve destination inventory server-side from the complete natural key.
  // The ID is deterministic: concurrent dispatches for the same variant converge
  // on the same ID, so the Put condition attribute_not_exists(id) serializes
  // creation instead of producing duplicate logical records.
  let destinationInventoryId: string | undefined;
  let shouldCreateDestinationInventory = false;

  if (getInventoryResult.Item) {
    const inventory = unmarshall(getInventoryResult.Item) as InventoryItem;
    deliveryItem.fromShelterName = inventory.shelterName || "Unknown Shelter";

    destinationInventoryId = buildDestinationInventoryId({
      donationId: inventory.donationId,
      shelterId: reservation.requestedByShelterId,
      size: inventory.size,
      condition: inventory.condition,
      ageGroup: inventory.ageGroup,
      subCategory: inventory.subCategory,
    });

    // Strongly consistent check: does this exact variant already exist?
    const getDestResult = await ddb.send(
      new GetItemCommand({
        TableName: INVENTORY_TABLE,
        Key: marshall({ id: destinationInventoryId }),
        ConsistentRead: true,
      })
    );

    if (getDestResult.Item) {
      const existing = unmarshall(getDestResult.Item) as InventoryItem;
      if (
        inventoryVariantMatches(existing, inventory, reservation.requestedByShelterId)
      ) {
        shouldCreateDestinationInventory = false;
      } else {
        // Deterministic ID collided with a different natural key — should not happen.
        return {
          statusCode: 409,
          body: JSON.stringify({ error: "Destination inventory identity conflict" }),
        };
      }
    } else {
      shouldCreateDestinationInventory = true;
    }
  }

  deliveryItem.destinationInventoryId = destinationInventoryId;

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

  const buildDispatchTransactItems = (createDest: boolean): TransactWriteItem[] => {
    const items: TransactWriteItem[] = [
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
    ];

    if (createDest && destinationInventoryId) {
      const sourceInventory = unmarshall(getInventoryResult.Item!) as InventoryItem;
      items.push({
        Put: {
          TableName: INVENTORY_TABLE,
          Item: marshall({
            id: destinationInventoryId,
            shelterId: reservation.requestedByShelterId,
            shelterName: reservation.requestedByShelterName,
            donationId: sourceInventory.donationId,
            category: sourceInventory.category,
            subCategory: sourceInventory.subCategory,
            condition: sourceInventory.condition,
            ageGroup: sourceInventory.ageGroup,
            size: sourceInventory.size,
            totalQuantity: 0,
            availableQuantity: 0,
            reservedQuantity: 0,
            unit: sourceInventory.unit,
            location: "Donor Pickup Location",
            receivedAt: now,
            createdAt: now,
            updatedAt: now,
          }),
          ConditionExpression: "attribute_not_exists(id)",
        },
      });
    }

    return items;
  };

  // Execute the dispatch transaction with one retry for destination-inventory
  // creation races. Concurrent dispatches for the same natural key converge on
  // the same deterministic ID; the Put condition attribute_not_exists(id)
  // serializes them. If the condition fails because another request created it
  // first, re-check strongly consistently and retry using the existing record.
  // Unrelated TransactionCanceledException failures are not retried blindly.
  let dispatchAttempts = 0;
  const maxDispatchAttempts = 2;
  for (;;) {
    dispatchAttempts++;
    try {
      await ddb.send(
        new TransactWriteItemsCommand({
          TransactItems: buildDispatchTransactItems(shouldCreateDestinationInventory),
        })
      );
      break;
    } catch (error) {
      const isDestinationCreateRace =
        error instanceof Error &&
        error.name === "TransactionCanceledException" &&
        shouldCreateDestinationInventory &&
        dispatchAttempts < maxDispatchAttempts;

      if (!isDestinationCreateRace) {
        throw error;
      }

      // Re-check the deterministic ID strongly consistently.
      const getDestResult = await ddb.send(
        new GetItemCommand({
          TableName: INVENTORY_TABLE,
          Key: marshall({ id: destinationInventoryId! }),
          ConsistentRead: true,
        })
      );

      if (getDestResult.Item) {
        const inventory = unmarshall(getInventoryResult.Item!) as InventoryItem;
        const existing = unmarshall(getDestResult.Item) as InventoryItem;
        if (
          inventoryVariantMatches(existing, inventory, reservation.requestedByShelterId)
        ) {
          // Another request created it first; use the existing record and retry.
          shouldCreateDestinationInventory = false;
          continue;
        }
      }

      throw error;
    }
  }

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

  // OTP brute-force protection: reject if the delivery is currently locked
  const now = new Date().toISOString();
  if (
    delivery.otpLockedUntil &&
    new Date(delivery.otpLockedUntil) > new Date()
  ) {
    return {
      statusCode: 429,
      body: JSON.stringify({
        error: "Too many failed OTP attempts. Delivery locked. Try again later.",
      }),
    };
  }

  // Verify OTP
  if (delivery.otpCode !== otpCode) {
    // Increment the failed-attempt counter atomically (single DynamoDB item update).
    const updateResult = await ddb.send(
      new UpdateItemCommand({
        TableName: DELIVERY_TABLE,
        Key: marshall({ id: deliveryId }),
        UpdateExpression:
          "SET otpAttempts = if_not_exists(otpAttempts, :start) + :inc",
        ConditionExpression:
          "attribute_not_exists(otpLockedUntil) OR otpLockedUntil < :now",
        ExpressionAttributeValues: marshall({
          ":start": 0,
          ":inc": 1,
          ":now": now,
        }),
        ReturnValues: "UPDATED_NEW",
      })
    );
    const updatedAttrs = updateResult.Attributes
      ? unmarshall(updateResult.Attributes)
      : {};
    const newAttempts = ((updatedAttrs.otpAttempts as unknown) as number) || 1;

    // Lock after five failed attempts.
    if (newAttempts >= 5) {
      await ddb.send(
        new UpdateItemCommand({
          TableName: DELIVERY_TABLE,
          Key: marshall({ id: deliveryId }),
          UpdateExpression: "SET otpLockedUntil = :lockUntil",
          ExpressionAttributeValues: marshall({
            ":lockUntil": new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          }),
        })
      );
    }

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

  // Get inventory to update reserved quantity (required - do not silently skip)
  const getInventoryResult = await ddb.send(
    new GetItemCommand({
      TableName: INVENTORY_TABLE,
      Key: marshall({ id: delivery.inventoryId }),
    })
  );

  if (!getInventoryResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Inventory item not found" }) };
  }

  const inventory = unmarshall(getInventoryResult.Item) as InventoryItem;

  // Resolve destination inventory ID at confirm time if the delivery was created
  // before destinationInventoryId was stored on Delivery records.
  let destinationInventoryId = delivery.destinationInventoryId;

  if (!destinationInventoryId) {
    const destQueryResult = await ddb.send(
      new QueryCommand({
        TableName: INVENTORY_TABLE,
        IndexName: "donationId",
        KeyConditionExpression: "donationId = :donationId",
        ExpressionAttributeValues: marshall({ ":donationId": inventory.donationId }),
      })
    );

    const destCandidates = (destQueryResult.Items || [])
      .map((item) => unmarshall(item) as InventoryItem)
      .filter(
        (item) =>
          item.shelterId === delivery.toShelterId &&
          item.donationId === inventory.donationId &&
          item.size === inventory.size &&
          item.condition === inventory.condition &&
          item.ageGroup === inventory.ageGroup &&
          item.subCategory === inventory.subCategory
      );

    if (destCandidates.length === 0) {
      return {
        statusCode: 409,
        body: JSON.stringify({
          error: "Destination inventory not found for this delivery",
        }),
      };
    }

    if (destCandidates.length > 1) {
      return {
        statusCode: 409,
        body: JSON.stringify({
          error: "Ambiguous: multiple destination inventory records found for this delivery",
        }),
      };
    }

    destinationInventoryId = destCandidates[0].id;
  }

  const transactItems: TransactWriteItem[] = [
    // Update delivery status and invalidate OTP atomically.
    // REMOVE otpCode prevents replay; condition on otpCode = :otpCode ensures
    // only one concurrent confirmation succeeds (the rest roll back).
    {
      Update: {
        TableName: DELIVERY_TABLE,
        Key: marshall({ id: deliveryId }),
        UpdateExpression:
          "SET #status = :status, verifiedAt = :now, verificationPhotos = :photos, verificationNotes = :notes, gpsCoordinates = :gps, otpAttempts = :zero, updatedAt = :now REMOVE otpCode",
        ConditionExpression:
          "#status IN (:dispatched, :en_route, :arrived) AND attribute_exists(otpCode) AND otpCode = :otpCode",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "VERIFIED",
          ":now": now,
          ":photos": verificationPhotos,
          ":notes": verificationNotes,
          ":gps": gpsCoordinates,
          ":zero": 0,
          ":otpCode": otpCode,
          ":dispatched": "DISPATCHED",
          ":en_route": "EN_ROUTE",
          ":arrived": "ARRIVED",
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
    // Decrement source shelter's reserved quantity atomically (relative update).
    // Using reservedQuantity = reservedQuantity - :qty applies the math to the current
    // stored value at execution time, preventing lost updates when concurrent
    // confirmations race. The condition reservedQuantity >= :qty prevents
    // over-release and guarantees the source quantity is released only once.
    {
      Update: {
        TableName: INVENTORY_TABLE,
        Key: marshall({ id: delivery.inventoryId }),
        UpdateExpression: "SET reservedQuantity = reservedQuantity - :qty, updatedAt = :now",
        ConditionExpression: "reservedQuantity >= :qty",
        ExpressionAttributeValues: marshall({
          ":qty": delivery.quantity,
          ":now": now,
        }),
      },
    },
    // Credit destination shelter's available quantity atomically (relative update).
    // The condition guarantees we credit the correct shelter's record and that it exists.
    // Destination credit is never silently skipped: if the record does not exist or the
    // shelter does not match, the whole transaction rolls back.
    {
      Update: {
        TableName: INVENTORY_TABLE,
        Key: marshall({ id: destinationInventoryId }),
        UpdateExpression: "SET availableQuantity = availableQuantity + :qty, updatedAt = :now",
        ConditionExpression: "attribute_exists(id) AND shelterId = :toShelterId",
        ExpressionAttributeValues: marshall({
          ":qty": delivery.quantity,
          ":now": now,
          ":toShelterId": delivery.toShelterId,
        }),
      },
    },
    // Audit event for destination inventory available quantity credit
    createAuditEvent(
      "INVENTORY_STATUS_CHANGED",
      destinationInventoryId,
      "INVENTORY",
      authUser.userId,
      "SHELTER",
      { destinationInventoryId },
      {
        destinationInventoryId,
        availableQuantity: `incremented by ${delivery.quantity}`,
      },
      {
        deliveryId,
        reservationId: delivery.reservationId,
        sourceInventoryId: delivery.inventoryId,
      }
    ),
    // Audit event for inventory reserved quantity changed
    createAuditEvent(
      "INVENTORY_STATUS_CHANGED",
      delivery.inventoryId,
      "INVENTORY",
      authUser.userId,
      "SHELTER",
      { ...inventory, reservedQuantity: inventory.reservedQuantity },
      { ...inventory, reservedQuantity: inventory.reservedQuantity - delivery.quantity },
      { deliveryId, reservationId: delivery.reservationId }
    ),
  ];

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

  if (!getReservationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Associated reservation not found" }) };
  }

  const reservation = unmarshall(getReservationResult.Item) as ReservationItem;

  // H7: A delivery may only be completed when its reservation has reached the
  // DELIVERED state (set by confirmDelivery when the delivery transitions to
  // VERIFIED). Reject reservations that are still REQUESTED/CONFIRMED/
  // DISPATCHED, already COMPLETED, or REJECTED.
  if (reservation.status !== "DELIVERED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Reservation must be delivered before completion. Current status: ${reservation.status}`,
      }),
    };
  }

  const updatedReservation = {
    ...reservation,
    status: "COMPLETED",
    completedAt: now,
    updatedAt: now,
  };

  const transactItems = [
    // Update delivery status
    {
      Update: {
        TableName: DELIVERY_TABLE,
        Key: marshall({ id: deliveryId }),
        UpdateExpression: "SET #status = :status, completedAt = :now, updatedAt = :now",
        ConditionExpression: "#status = :verified",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "COMPLETED",
          ":now": now,
          ":verified": "VERIFIED",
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

  transactItems.push({
    Update: {
      TableName: RESERVATION_TABLE,
      Key: marshall({ id: delivery.reservationId }),
      UpdateExpression: "SET #status = :status, completedAt = :now, updatedAt = :now",
      ConditionExpression: "#status = :delivered",
      ExpressionAttributeNames: {
        "#status": "status",
      },
      ExpressionAttributeValues: marshall({
        ":status": "COMPLETED",
        ":now": now,
        ":delivered": "DELIVERED",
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
      reservation,
      updatedReservation,
      { deliveryId }
    )
  );

  await ddb.send(new TransactWriteItemsCommand({ TransactItems: transactItems }));

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...updatedDelivery,
      reservation: updatedReservation,
    }),
  };
}

async function handleMarkEnRoute(
  args: MarkEnRouteArgs,
  authUser: AuthenticatedUser
) {
  const { deliveryId, volunteerId } = args;

  if (!deliveryId || !volunteerId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  // Authorization: assigned volunteer or ADMIN
  const authContext: AuthContext = { user: authUser };
  const authCheck = requireVolunteerIdentity(authContext, volunteerId);
  if (authCheck.success === false) {
    return authCheck.error;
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

  // Prevent unrelated volunteers from changing delivery status
  if (delivery.volunteerId !== volunteerId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: You are not assigned to this delivery" }),
    };
  }

  // Enforce status ordering: DISPATCHED -> EN_ROUTE
  if (delivery.status !== "DISPATCHED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Delivery must be dispatched before marking en route. Current status: ${delivery.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousDeliveryState = { ...delivery };
  const updatedDelivery = {
    ...delivery,
    status: "EN_ROUTE",
    updatedAt: now,
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Conditional write prevents concurrent or repeated transitions
        {
          Update: {
            TableName: DELIVERY_TABLE,
            Key: marshall({ id: deliveryId }),
            UpdateExpression: "SET #status = :status, updatedAt = :now",
            ConditionExpression: "#status = :dispatched",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "EN_ROUTE",
              ":now": now,
              ":dispatched": "DISPATCHED",
            }),
          },
        },
        // Audit event for delivery marked en route
        createAuditEvent(
          "DELIVERY_EN_ROUTE",
          deliveryId,
          "DELIVERY",
          authUser.userId,
          "VOLUNTEER",
          previousDeliveryState,
          updatedDelivery,
          { volunteerId }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedDelivery),
  };
}

async function handleMarkArrived(
  args: MarkArrivedArgs,
  authUser: AuthenticatedUser
) {
  const { deliveryId, volunteerId } = args;

  if (!deliveryId || !volunteerId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  // Authorization: assigned volunteer or ADMIN
  const authContext: AuthContext = { user: authUser };
  const authCheck = requireVolunteerIdentity(authContext, volunteerId);
  if (authCheck.success === false) {
    return authCheck.error;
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

  // Prevent unrelated volunteers from changing delivery status
  if (delivery.volunteerId !== volunteerId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: You are not assigned to this delivery" }),
    };
  }

  // Enforce status ordering: EN_ROUTE -> ARRIVED
  if (delivery.status !== "EN_ROUTE") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Delivery must be en route before marking arrived. Current status: ${delivery.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousDeliveryState = { ...delivery };
  const updatedDelivery = {
    ...delivery,
    status: "ARRIVED",
    arrivedAt: now,
    updatedAt: now,
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Conditional write prevents concurrent or repeated transitions
        {
          Update: {
            TableName: DELIVERY_TABLE,
            Key: marshall({ id: deliveryId }),
            UpdateExpression: "SET #status = :status, arrivedAt = :now, updatedAt = :now",
            ConditionExpression: "#status = :en_route",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "ARRIVED",
              ":now": now,
              ":en_route": "EN_ROUTE",
            }),
          },
        },
        // Audit event for delivery marked arrived
        createAuditEvent(
          "DELIVERY_ARRIVED",
          deliveryId,
          "DELIVERY",
          authUser.userId,
          "VOLUNTEER",
          previousDeliveryState,
          updatedDelivery,
          { volunteerId }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedDelivery),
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
      case "markEnRoute":
        return await handleMarkEnRoute(arguments_ as unknown as MarkEnRouteArgs, authContext.user);
      case "markArrived":
        return await handleMarkArrived(arguments_ as unknown as MarkArrivedArgs, authContext.user);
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