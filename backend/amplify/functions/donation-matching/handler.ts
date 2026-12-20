import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID } from "crypto";
import { randomInt } from "crypto";
import {
  extractAuthContext,
  requireVolunteerIdentity,
  type AuthenticatedUser,
} from "../shared/auth";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });

const DONATION_TABLE = process.env.TABLE_NAME!;
const PICKUP_TABLE = process.env.PICKUP_TABLE_NAME!;
const INVENTORY_TABLE = process.env.INVENTORY_TABLE_NAME!;
const AUDIT_TABLE = process.env.AUDIT_TABLE_NAME!;

interface ClaimPickupArgs {
  donationId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
}

interface SubmitCollectionArgs {
  pickupId: string;
  collectedQuantities: Record<string, Record<string, number>>;
  acceptedQuantities: Record<string, Record<string, number>>;
  rejectedQuantities: Record<string, Record<string, number>>;
  rejectionReasons: string[];
  inspectionNotes: string;
  inspectionPhotos: string[];
}

interface DonationItem {
  id: string;
  donorId: string;
  status: string;
  claimedBy?: string;
  claimedAt?: string;
  category: string;
  subCategory?: string;
  condition: string;
  ageGroup?: string;
  size?: string;
  quantity: number;
  donorName?: string;
  [key: string]: unknown;
}

interface PickupItem {
  id: string;
  donationId: string;
  volunteerId: string;
  status: string;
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

async function handleClaimPickup(
  args: ClaimPickupArgs,
  authUser: AuthenticatedUser
) {
  const { donationId, volunteerId, volunteerName, volunteerPhone } = args;

  if (!donationId || !volunteerId || !volunteerName || !volunteerPhone) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields" }) };
  }

  // Authorization: verify the caller is the volunteer they claim to be
  const authCheck = requireVolunteerIdentity({ user: authUser, error: undefined }, volunteerId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  const getDonationResult = await ddb.send(
    new GetItemCommand({
      TableName: DONATION_TABLE,
      Key: marshall({ id: donationId }),
    })
  );

  if (!getDonationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Donation not found" }) };
  }

  const donation = unmarshall(getDonationResult.Item) as DonationItem;

  if (donation.status !== "AVAILABLE" && donation.status !== "PENDING") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Donation cannot be claimed. Current status: ${donation.status}`,
      }),
    };
  }

  if (donation.claimedBy) {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: "Donation already claimed by another volunteer",
      }),
    };
  }

  const pickupId = randomUUID();
  const now = new Date().toISOString();
  const otpCode = generateOTP();
  const otpExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  const pickupItem: PickupItem = {
    id: pickupId,
    donationId,
    volunteerId,
    volunteerName,
    volunteerPhone,
    status: "ASSIGNED",
    assignedAt: now,
    otpCode,
    otpExpiresAt,
    createdAt: now,
    updatedAt: now,
  };

  const previousDonationState = { ...donation };
  const newDonationState = {
    ...donation,
    status: "CLAIMED",
    claimedBy: volunteerId,
    claimedAt: now,
    updatedAt: now,
  };

  const previousPickupState = {};
  const newPickupState = pickupItem;

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: DONATION_TABLE,
            Key: marshall({ id: donationId }),
            UpdateExpression:
              "SET #status = :status, claimedBy = :volunteerId, claimedAt = :now, updatedAt = :now",
            ConditionExpression:
              "attribute_not_exists(claimedBy) AND (#status = :available OR #status = :pending)",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "CLAIMED",
              ":volunteerId": volunteerId,
              ":now": now,
              ":available": "AVAILABLE",
              ":pending": "PENDING",
            }),
          },
        },
        {
          Put: {
            TableName: PICKUP_TABLE,
            Item: marshall(pickupItem),
            ConditionExpression: "attribute_not_exists(id)",
          },
        },
        createAuditEvent(
          "PICKUP_CLAIMED",
          donationId,
          "DONATION",
          authUser.userId,
          "VOLUNTEER",
          previousDonationState,
          newDonationState,
          { pickupId, volunteerName }
        ),
        createAuditEvent(
          "PICKUP_CLAIMED",
          pickupId,
          "PICKUP",
          authUser.userId,
          "VOLUNTEER",
          previousPickupState,
          newPickupState,
          { donationId }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...pickupItem,
      donation: newDonationState,
    }),
  };
}

async function handleSubmitCollection(
  args: SubmitCollectionArgs,
  authUser: AuthenticatedUser
) {
  const {
    pickupId,
    collectedQuantities,
    acceptedQuantities,
    rejectedQuantities,
    rejectionReasons,
    inspectionNotes,
    inspectionPhotos,
  } = args;

  if (!pickupId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing pickupId" }) };
  }

  const getPickupResult = await ddb.send(
    new GetItemCommand({
      TableName: PICKUP_TABLE,
      Key: marshall({ id: pickupId }),
    })
  );

  if (!getPickupResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Pickup not found" }) };
  }

  const pickup = unmarshall(getPickupResult.Item) as PickupItem;

  // Authorization: verify the caller is the volunteer assigned to this pickup
  const authCheck = requireVolunteerIdentity({ user: authUser, error: undefined }, pickup.volunteerId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  if (pickup.status !== "ASSIGNED" && pickup.status !== "EN_ROUTE" && pickup.status !== "ARRIVED") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Pickup cannot be collected. Current status: ${pickup.status}` }),
    };
  }

  const getDonationResult = await ddb.send(
    new GetItemCommand({
      TableName: DONATION_TABLE,
      Key: marshall({ id: pickup.donationId }),
    })
  );

  if (!getDonationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Associated donation not found" }) };
  }

  const donation = unmarshall(getDonationResult.Item) as DonationItem;

  let totalAccepted = 0;
  for (const category of Object.values(acceptedQuantities)) {
    for (const qty of Object.values(category)) {
      totalAccepted += qty;
    }
  }

  const now = new Date().toISOString();

  const previousPickupState = { ...pickup };
  const updatedPickup = {
    ...pickup,
    status: "INSPECTION_COMPLETE",
    collectedAt: now,
    collectedQuantities,
    acceptedQuantities,
    rejectedQuantities,
    rejectionReasons,
    inspectionNotes,
    inspectionPhotos,
    inspectionCompletedAt: now,
    updatedAt: now,
  };

  const previousDonationState = { ...donation };
  const updatedDonation = {
    ...donation,
    status: "INSPECTED",
    actualQuantities: { collectedQuantities, acceptedQuantities, rejectedQuantities },
    inspectionNotes,
    inspectionPhotos,
    inspectedBy: pickup.volunteerId,
    inspectedAt: now,
    updatedAt: now,
  };

  // Build transaction items
  const transactItems = [
    // Update pickup
    {
      Update: {
        TableName: PICKUP_TABLE,
        Key: marshall({ id: pickupId }),
        UpdateExpression:
          "SET #status = :status, collectedAt = :now, collectedQuantities = :collected, acceptedQuantities = :accepted, rejectedQuantities = :rejected, rejectionReasons = :reasons, inspectionNotes = :notes, inspectionPhotos = :photos, inspectionCompletedAt = :now, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "INSPECTION_COMPLETE",
          ":now": now,
          ":collected": collectedQuantities,
          ":accepted": acceptedQuantities,
          ":rejected": rejectedQuantities,
          ":reasons": rejectionReasons,
          ":notes": inspectionNotes,
          ":photos": inspectionPhotos,
        }),
      },
    },
    // Update donation
    {
      Update: {
        TableName: DONATION_TABLE,
        Key: marshall({ id: donation.id }),
        UpdateExpression:
          "SET #status = :status, actualQuantities = :actual, inspectionNotes = :notes, inspectionPhotos = :photos, inspectedBy = :inspector, inspectedAt = :now, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: marshall({
          ":status": "INSPECTED",
          ":actual": { collectedQuantities, acceptedQuantities, rejectedQuantities },
          ":notes": inspectionNotes,
          ":photos": inspectionPhotos,
          ":inspector": pickup.volunteerId,
          ":now": now,
        }),
      },
    },
    // Audit event for donation inspected
    createAuditEvent(
      "DONATION_INSPECTED",
      donation.id,
      "DONATION",
      authUser.userId,
      "VOLUNTEER",
      previousDonationState,
      updatedDonation,
      { pickupId, totalAccepted }
    ),
    // Audit event for pickup collected
    createAuditEvent(
      "PICKUP_COLLECTED",
      pickupId,
      "PICKUP",
      authUser.userId,
      "VOLUNTEER",
      previousPickupState,
      updatedPickup,
      { donationId: donation.id, totalAccepted }
    ),
  ];

  // Create inventory items for accepted quantities
  for (const [category, sizes] of Object.entries(acceptedQuantities)) {
    for (const [size, quantity] of Object.entries(sizes)) {
      if (quantity > 0) {
        const inventoryId = randomUUID();
        const inventoryItem = {
          Put: {
            TableName: INVENTORY_TABLE,
            Item: marshall({
              id: inventoryId,
              shelterId: donation.donorId,
              shelterName: donation.donorName || "Donor Location",
              donationId: donation.id,
              category,
              subCategory: donation.subCategory,
              condition: donation.condition,
              ageGroup: donation.ageGroup,
              size,
              totalQuantity: quantity,
              availableQuantity: quantity,
              reservedQuantity: 0,
              unit: "pieces",
              location: "Donor Pickup Location",
              receivedAt: now,
              createdAt: now,
              updatedAt: now,
            }),
            ConditionExpression: "attribute_not_exists(id)",
          },
        };

        transactItems.push(inventoryItem);
        transactItems.push(
          createAuditEvent(
            "INVENTORY_CREATED",
            inventoryId,
            "INVENTORY",
            authUser.userId,
            "VOLUNTEER",
            {},
            {
              id: inventoryId,
              shelterId: donation.donorId,
              shelterName: donation.donorName || "Donor Location",
              donationId: donation.id,
              category,
              subCategory: donation.subCategory,
              condition: donation.condition,
              ageGroup: donation.ageGroup,
              size,
              totalQuantity: quantity,
              availableQuantity: quantity,
              reservedQuantity: 0,
              unit: "pieces",
              location: "Donor Pickup Location",
              receivedAt: now,
              createdAt: now,
              updatedAt: now,
            },
            { donationId: donation.id, pickupId }
          )
        );
      }
    }
  }

  await ddb.send(new TransactWriteItemsCommand({ TransactItems: transactItems }));

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...updatedPickup,
      donation: updatedDonation,
    }),
  };
}

/**
 * Core request-processing logic, extracted for testability.
 * Takes only the API Gateway event and returns a guaranteed APIGatewayProxyResult.
 */
export async function processEvent(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  console.log("donation-matching invoked", JSON.stringify(event, null, 2));

  try {
    // Extract authentication context
    const authContext = extractAuthContext(event);
    if (!authContext.user) {
      return authContext.error as APIGatewayProxyResult;
    }

    const body = JSON.parse(event.body || "{}") as Record<string, unknown>;
    const operation = (body.operation as string) || "claimPickup";
    const arguments_ = body.arguments as Record<string, unknown>;

    switch (operation) {
      case "claimPickup":
        return await handleClaimPickup(arguments_ as unknown as ClaimPickupArgs, authContext.user);
      case "submitPickupCollection":
        return await handleSubmitCollection(arguments_ as unknown as SubmitCollectionArgs, authContext.user);
      default:
        return {
          statusCode: 400,
          body: JSON.stringify({ error: `Unknown operation: ${operation}` }),
        };
    }
  } catch (error) {
    console.error("Error in donation-matching:", error);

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