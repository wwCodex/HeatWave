import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
  UpdateItemCommand,
  type TransactWriteItem,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID, createHash } from "crypto";
import { randomInt } from "crypto";
import {
  extractAuthContext,
  requireVolunteerIdentity,
  requireDonorIdentity,
  type AuthenticatedUser,
  type AuthContext,
} from "../shared/auth";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });

const DONATION_TABLE = process.env.TABLE_NAME!;
const PICKUP_TABLE = process.env.PICKUP_TABLE_NAME!;
const INVENTORY_TABLE = process.env.INVENTORY_TABLE_NAME!;
const USER_PROFILE_TABLE = process.env.USER_PROFILE_TABLE_NAME!;
const AUDIT_TABLE = process.env.AUDIT_TABLE_NAME!;

interface ClaimPickupArgs {
  donationId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
}

interface SubmitCollectionArgs {
  pickupId: string;
  shelterId?: string;
  collectedQuantities: Record<string, Record<string, number>>;
  acceptedQuantities: Record<string, Record<string, number>>;
  rejectedQuantities: Record<string, Record<string, number>>;
  rejectionReasons: string[];
  inspectionNotes: string;
  inspectionPhotos: string[];
}

interface CreateDonationArgs {
  donorId: string;
  category: string;
  quantity: number;
  condition: string;
  subCategory?: string;
  ageGroup?: string;
  size?: string;
  donorName?: string;
  donorPhone?: string;
  description?: string;
  pickupInstructions?: string;
  preferredPickupDate?: string;
  preferredPickupTimeWindow?: string;
  photos?: string[];
}

interface StartPickupArgs {
  pickupId: string;
  volunteerId: string;
}

interface ArrivePickupArgs {
  pickupId: string;
  volunteerId: string;
}

interface VerifyPickupOTPArgs {
  pickupId: string;
  otpCode: string;
}

const VALID_CATEGORIES = [
  "CLOTHING",
  "BLANKETS",
  "FOOTWEAR",
  "ACCESSORIES",
  "CHILDREN_WEAR",
  "OTHER",
];

const VALID_CONDITIONS = ["NEW", "LIKE_NEW", "GOOD", "FAIR", "POOR"];

const VALID_AGE_GROUPS = ["INFANT", "CHILD", "TEEN", "ADULT", "SENIOR", "ALL"];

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
  donorPhone?: string;
  pickupInstructions?: string;
  preferredPickupDate?: string;
  preferredPickupTimeWindow?: string;
  [key: string]: unknown;
}

interface PickupItem {
  id: string;
  donationId: string;
  volunteerId: string;
  status: string;
  otpCode?: string;
  otpExpiresAt?: string;
  otpAttempts?: number;
  otpLockedUntil?: string;
  otpVerified?: boolean;
  [key: string]: unknown;
}

function generateOTP(): string {
  // Use cryptographically secure random integer
  return randomInt(100000, 999999).toString();
}

/**
 * Derive a deterministic inventory id from the donation and item attributes.
 * The same donation + shelter + category + size + condition + ageGroup +
 * subCategory always resolves to the same id, which makes inventory creation
 * idempotent: a retried submission targets the identical record, and the
 * `attribute_not_exists(id)` condition on the Put ensures it is only created
 * once even under concurrent submissions.
 */
function deriveInventoryId(args: {
  donationId: string;
  shelterId: string;
  category: string;
  size: string;
  condition: string;
  ageGroup?: string | null;
  subCategory?: string | null;
}): string {
  const payload = JSON.stringify([
    args.donationId,
    args.shelterId,
    args.category,
    args.size,
    args.condition,
    args.ageGroup ?? "",
    args.subCategory ?? "",
  ]);
  const digest = createHash("sha256").update(payload).digest("base64url");
  return `inventory#${digest}`;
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

async function handleCreateDonation(
  args: CreateDonationArgs,
  authUser: AuthenticatedUser
) {
  const {
    donorId,
    category,
    quantity,
    condition,
    subCategory,
    ageGroup,
    size,
    donorName,
    donorPhone,
    description,
    pickupInstructions,
    preferredPickupDate,
    preferredPickupTimeWindow,
    photos,
  } = args;

  if (
    !donorId ||
    !category ||
    !condition ||
    quantity === undefined ||
    quantity === null
  ) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        error: "Missing required fields: donorId, category, quantity, condition",
      }),
    };
  }

  if (!VALID_CATEGORIES.includes(category)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Invalid category: ${category}` }),
    };
  }

  if (!VALID_CONDITIONS.includes(condition)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Invalid condition: ${condition}` }),
    };
  }

  if (ageGroup !== undefined && !VALID_AGE_GROUPS.includes(ageGroup)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Invalid ageGroup: ${ageGroup}` }),
    };
  }

  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Quantity must be a positive integer" }),
    };
  }

  // Authorization: only the donor (or an ADMIN) may create a donation for donorId.
  // This prevents users from creating donations on behalf of another donor.
  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireDonorIdentity(authContext, donorId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  const donationId = randomUUID();
  const now = new Date().toISOString();

  const newDonationState: DonationItem = {
    id: donationId,
    donorId,
    status: "PENDING",
    category,
    condition,
    quantity,
    createdAt: now,
    updatedAt: now,
    ...(subCategory !== undefined ? { subCategory } : {}),
    ...(ageGroup !== undefined ? { ageGroup } : {}),
    ...(size !== undefined ? { size } : {}),
    ...(donorName !== undefined ? { donorName } : {}),
    ...(donorPhone !== undefined ? { donorPhone } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(pickupInstructions !== undefined ? { pickupInstructions } : {}),
    ...(preferredPickupDate !== undefined ? { preferredPickupDate } : {}),
    ...(preferredPickupTimeWindow !== undefined ? { preferredPickupTimeWindow } : {}),
    ...(photos !== undefined ? { photos } : {}),
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Put: {
            TableName: DONATION_TABLE,
            Item: marshall(newDonationState),
            ConditionExpression: "attribute_not_exists(id)",
          },
        },
        createAuditEvent(
          "DONATION_CREATED",
          donationId,
          "DONATION",
          authUser.userId,
          "DONOR",
          {},
          newDonationState,
          { donorId, category, quantity, condition }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(newDonationState),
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

async function handleStartPickup(
  args: StartPickupArgs,
  authUser: AuthenticatedUser
) {
  const { pickupId, volunteerId } = args;

  if (!pickupId || !volunteerId) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing required fields: pickupId, volunteerId" }),
    };
  }

  // Authorization: verify the caller is the volunteer they claim to be
  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireVolunteerIdentity(authContext, volunteerId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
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
  if (pickup.volunteerId !== volunteerId) {
    return {
      statusCode: 403,
      body: JSON.stringify({
        error: "Forbidden: You can only start pickups assigned to you",
      }),
    };
  }

  if (pickup.status !== "ASSIGNED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Pickup cannot be started. Current status: ${pickup.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousPickupState = { ...pickup };
  const updatedPickup = {
    ...pickup,
    status: "EN_ROUTE",
    startedAt: now,
    updatedAt: now,
  };

  // Conditional write prevents concurrent or repeated transitions out of ASSIGNED.
  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: PICKUP_TABLE,
            Key: marshall({ id: pickupId }),
            UpdateExpression:
              "SET #status = :status, startedAt = :now, updatedAt = :now",
            ConditionExpression: "#status = :assigned",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":status": "EN_ROUTE",
              ":now": now,
              ":assigned": "ASSIGNED",
            }),
          },
        },
        createAuditEvent(
          "PICKUP_STARTED",
          pickupId,
          "PICKUP",
          authUser.userId,
          "VOLUNTEER",
          previousPickupState,
          updatedPickup,
          {}
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedPickup),
  };
}

async function handleArrivePickup(
  args: ArrivePickupArgs,
  authUser: AuthenticatedUser
) {
  const { pickupId, volunteerId } = args;

  if (!pickupId || !volunteerId) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing required fields: pickupId, volunteerId" }),
    };
  }

  // Authorization: verify the caller is the volunteer they claim to be
  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireVolunteerIdentity(authContext, volunteerId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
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
  if (pickup.volunteerId !== volunteerId) {
    return {
      statusCode: 403,
      body: JSON.stringify({
        error: "Forbidden: You can only arrive at pickups assigned to you",
      }),
    };
  }

  if (pickup.status !== "EN_ROUTE") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Pickup cannot be marked arrived. Current status: ${pickup.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  const previousPickupState = { ...pickup };
  const updatedPickup = {
    ...pickup,
    status: "ARRIVED",
    arrivedAt: now,
    updatedAt: now,
  };

  // Conditional write prevents concurrent or repeated transitions out of EN_ROUTE.
  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: PICKUP_TABLE,
            Key: marshall({ id: pickupId }),
            UpdateExpression:
              "SET #status = :status, arrivedAt = :now, updatedAt = :now",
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
        createAuditEvent(
          "PICKUP_ARRIVED",
          pickupId,
          "PICKUP",
          authUser.userId,
          "VOLUNTEER",
          previousPickupState,
          updatedPickup,
          {}
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedPickup),
  };
}

async function handleVerifyPickupOTP(
  args: VerifyPickupOTPArgs,
  authUser: AuthenticatedUser
) {
  const { pickupId, otpCode } = args;

  if (!pickupId || !otpCode) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing required fields: pickupId, otpCode" }),
    };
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

  // Authorization: only the donation owner (or an ADMIN) may verify the pickup OTP.
  const authContext: AuthContext = { user: authUser, error: undefined };
  const authCheck = requireDonorIdentity(authContext, donation.donorId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  // The volunteer must have arrived before the donor can verify handoff.
  if (pickup.status !== "ARRIVED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Pickup must be arrived before OTP verification. Current status: ${pickup.status}`,
      }),
    };
  }

  const now = new Date().toISOString();

  // Lock check: reject verification while the pickup is locked after failed attempts.
  if (pickup.otpLockedUntil && new Date(pickup.otpLockedUntil) > new Date()) {
    return {
      statusCode: 429,
      body: JSON.stringify({
        error: "Too many failed OTP attempts. Pickup locked. Try again later.",
      }),
    };
  }

  // OTP mismatch: atomically record the failed attempt and lock after five failures.
  if (pickup.otpCode !== otpCode) {
    const updateResult = await ddb.send(
      new UpdateItemCommand({
        TableName: PICKUP_TABLE,
        Key: marshall({ id: pickupId }),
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

    // Lock for 15 minutes after five failed attempts.
    if (newAttempts >= 5) {
      await ddb.send(
        new UpdateItemCommand({
          TableName: PICKUP_TABLE,
          Key: marshall({ id: pickupId }),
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

  // Expiry check: reject expired OTP codes.
  if (pickup.otpExpiresAt && new Date(pickup.otpExpiresAt) < new Date()) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "OTP code has expired" }),
    };
  }

  // Success: invalidate the OTP (prevents replay) and mark the pickup verified.
  // The condition on otpCode = :otpCode ensures only one concurrent verification
  // wins; the rest roll back with TransactionCanceledException (409).
  const previousPickupState = { ...pickup };
  const updatedPickup = {
    ...pickup,
    otpVerified: true,
    otpAttempts: 0,
    updatedAt: now,
  };

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Update: {
            TableName: PICKUP_TABLE,
            Key: marshall({ id: pickupId }),
            UpdateExpression:
              "REMOVE otpCode SET otpVerified = :true, otpAttempts = :zero, updatedAt = :now",
            ConditionExpression:
              "#status = :arrived AND attribute_exists(otpCode) AND otpCode = :otpCode",
            ExpressionAttributeNames: {
              "#status": "status",
            },
            ExpressionAttributeValues: marshall({
              ":arrived": "ARRIVED",
              ":true": true,
              ":zero": 0,
              ":now": now,
              ":otpCode": otpCode,
            }),
          },
        },
        createAuditEvent(
          "PICKUP_OTP_VERIFIED",
          pickupId,
          "PICKUP",
          authUser.userId,
          "DONOR",
          previousPickupState,
          updatedPickup,
          {}
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify(updatedPickup),
  };
}

async function handleSubmitCollection(
  args: SubmitCollectionArgs,
  authUser: AuthenticatedUser
) {
  const {
    pickupId,
    shelterId,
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

  // Fetch the pickup first so every authorization check is against
  // server-stored data, never against client-supplied values.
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

  // Authorization: the caller must be the volunteer assigned to this pickup.
  // (requireVolunteerIdentity enforces the VOLUNTEER/ADMIN role and userId
  // ownership; no shelter identity is required from the volunteer.)
  const authCheck = requireVolunteerIdentity({ user: authUser, error: undefined }, pickup.volunteerId);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }
  // Explicit ownership guard: the authenticated volunteer owns this pickup.
  if (authUser.userId !== pickup.volunteerId && !authUser.isAdmin) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: You can only submit collections for your own pickups" }),
    };
  }

  // Idempotent replay: if this pickup's collection has already been completed
  // (concurrent submission by another request, or a client retry after
  // success), return the current server state instead of erroring or creating
  // duplicate inventory. Combined with the conditional writes below and
  // deterministic inventory ids, this guarantees exactly-once processing.
  if (pickup.status === "INSPECTION_COMPLETE") {
    const getDonationReplayResult = await ddb.send(
      new GetItemCommand({
        TableName: DONATION_TABLE,
        Key: marshall({ id: pickup.donationId }),
      })
    );
    if (!getDonationReplayResult.Item) {
      return { statusCode: 404, body: JSON.stringify({ error: "Associated donation not found" }) };
    }
    const donationReplay = unmarshall(getDonationReplayResult.Item) as DonationItem;
    return {
      statusCode: 200,
      body: JSON.stringify({ ...pickup, donation: donationReplay }),
    };
  }

  // Collection cannot proceed without a verified pickup handoff (OTP verified).
  if (pickup.status !== "ARRIVED" || pickup.otpVerified !== true) {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: "Pickup handoff must be verified before collection" }),
    };
  }

  // Resolve the receiving shelter from trusted server-side records: the
  // shelter the authenticated volunteer is affiliated with. Never trust a
  // client-supplied shelterId to establish authorisation.
  const getVolunteerProfileResult = await ddb.send(
    new GetItemCommand({
      TableName: USER_PROFILE_TABLE,
      Key: marshall({ userId: authUser.userId }),
    })
  );
  const volunteerProfile = getVolunteerProfileResult.Item ? unmarshall(getVolunteerProfileResult.Item) : null;
  const receivingShelterId = volunteerProfile?.shelterId;
  if (!receivingShelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Volunteer has no shelter affiliation" }),
    };
  }
  // A client-supplied shelterId, if present, must match the server-trusted one.
  if (shelterId && shelterId !== receivingShelterId) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: shelterId does not match your affiliated shelter" }),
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

  // Verify the receiving shelter is authorised to receive the donation, and
  // read its display name from the trusted server-side profile.
  const getShelterProfileResult = await ddb.send(
    new GetItemCommand({
      TableName: USER_PROFILE_TABLE,
      Key: marshall({ userId: receivingShelterId }),
    })
  );
  const shelterProfile = getShelterProfileResult.Item ? unmarshall(getShelterProfileResult.Item) : null;
  if (
    !shelterProfile ||
    shelterProfile.role !== "SHELTER" ||
    shelterProfile.isActive === false
  ) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: Receiving shelter is not authorised to receive inventory" }),
    };
  }
  const shelterName = shelterProfile.shelterName || "Unknown Shelter";

  // The donation must be in the CLAIMED state (claimed but not yet inspected)
  // for collection to proceed. Any other state is an invalid lifecycle
  // transition and is rejected. The conditional Update below enforces this
  // atomically under concurrency; this check fails fast with a clear error.
  if (donation.status !== "CLAIMED") {
    return {
      statusCode: 409,
      body: JSON.stringify({
        error: `Donation is not in a collectable state. Current status: ${donation.status}`,
      }),
    };
  }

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
        ConditionExpression:
          "#status = :arrived AND otpVerified = :verified",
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
          ":arrived": "ARRIVED",
          ":verified": true,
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
        ConditionExpression: "#status = :claimed",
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
          ":claimed": "CLAIMED",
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
        const inventoryId = deriveInventoryId({
          donationId: donation.id,
          shelterId: receivingShelterId,
          category,
          size,
          condition: donation.condition,
          ageGroup: donation.ageGroup ?? null,
          subCategory: donation.subCategory ?? null,
        });
        const inventoryItem = {
          Put: {
            TableName: INVENTORY_TABLE,
            Item: marshall({
              id: inventoryId,
              shelterId: receivingShelterId,
              shelterName,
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
              shelterId,
              shelterName,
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
      case "createDonation":
        return await handleCreateDonation(arguments_ as unknown as CreateDonationArgs, authContext.user);
      case "claimPickup":
        return await handleClaimPickup(arguments_ as unknown as ClaimPickupArgs, authContext.user);
      case "startPickup":
        return await handleStartPickup(arguments_ as unknown as StartPickupArgs, authContext.user);
      case "arrivePickup":
        return await handleArrivePickup(arguments_ as unknown as ArrivePickupArgs, authContext.user);
      case "verifyPickupOTP":
        return await handleVerifyPickupOTP(arguments_ as unknown as VerifyPickupOTPArgs, authContext.user);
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
      // Inspect cancellation reasons to distinguish a duplicate/idempotent
      // conflict (conditional write failed because the pickup/donation was
      // already transitioned, or inventory already exists) from an unrelated
      // transaction failure (throttling, validation, etc.). Conditional writes
      // on the pickup, donation, and inventory Put all use
      // attribute_not_exists / status-equality, so any ConditionalCheckFailed
      // means a concurrent submission won or the lifecycle state changed.
      const txErr = error as Error & {
        cancellationReasons?: Array<{ Code?: string; Item?: Record<string, unknown> }>;
      };
      const reasons = txErr.cancellationReasons;
      const isConditionalConflict =
        Array.isArray(reasons) &&
        reasons.some((reason) => reason.Code === "ConditionalCheckFailed");

      if (isConditionalConflict) {
        return {
          statusCode: 409,
          body: JSON.stringify({
            error: "Operation failed due to concurrent modification or invalid lifecycle state. Please retry.",
          }),
        };
      }

      // Cancellation reasons unavailable or ambiguous: do not falsely report a
      // conflict. Return an appropriate server error.
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Transaction cancelled. Please retry." }),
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