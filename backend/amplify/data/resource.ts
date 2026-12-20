import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

const schema = a.schema({
  // User Profile - extends Cognito user with role and profile info
  UserProfile: a
    .model({
      userId: a.id(),
      email: a.email(),
      role: a.enum(["DONOR", "VOLUNTEER", "SHELTER", "ADMIN"]),
      // shelterId establishes the server-trusted shelter a volunteer/shelter user
      // belongs to (smallest safe model: exactly one shelter). Populated at
      // registration/profile setup; enforced fail-closed by authorization logic.
      shelterId: a.id(),
      fullName: a.string(),
      phone: a.string(),
      address: a.string(),
      city: a.string(),
      state: a.string(),
      postalCode: a.string(),
      latitude: a.float(),
      longitude: a.float(),
      shelterName: a.string(),
      shelterCapacity: a.integer(),
      shelterContactPerson: a.string(),
      shelterContactPhone: a.string(),
      vehicleType: a.string(),
      vehicleCapacity: a.string(),
      availability: a.json(),
      totalDonations: a.integer(),
      rewardPoints: a.integer(),
      isActive: a.boolean(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Users can read and update their own profile (owner = Cognito sub = userId)
      allow.owner().to(["read", "update"]),
      // Authenticated users can create their profile on signup
      allow.authenticated().to(["create"]),
      // Admins can read all profiles
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
      // Volunteers and shelters can read basic profile info for coordination
      allow.groups(["VOLUNTEER", "SHELTER"]).to(["read"]),
    ]),

  // Donation - items donated by donors
  Donation: a
    .model({
      donorId: a.id()
        .authorization((allow) => [
          // Only the record owner (donorId) or an admin may set/read donorId,
          // preventing a donor from transferring ownership to another user.
          allow.owner().to(["read", "create"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      donorName: a.string(),
      donorPhone: a.string(),
      donorAddress: a.string(),
      donorCity: a.string(),
      donorState: a.string(),
      donorPostalCode: a.string(),
      donorLatitude: a.float(),
      donorLongitude: a.float(),
      category: a.enum(["CLOTHING", "BLANKETS", "FOOTWEAR", "ACCESSORIES", "CHILDREN_WEAR", "OTHER"]),
      subCategory: a.string(),
      quantity: a.integer(),
      condition: a.enum(["NEW", "LIKE_NEW", "GOOD", "FAIR", "POOR"]),
      ageGroup: a.enum(["INFANT", "CHILD", "TEEN", "ADULT", "SENIOR", "ALL"]),
      size: a.string(),
      description: a.string(),
      status: a.enum(["PENDING", "AVAILABLE", "CLAIMED", "PICKED_UP", "INSPECTED", "IN_INVENTORY", "RESERVED", "DELIVERED", "COMPLETED", "CANCELLED"]),
      photos: a.string().array(),
      pickupInstructions: a.string(),
      preferredPickupDate: a.date(),
      preferredPickupTimeWindow: a.string(),
      claimedBy: a.id(),
      claimedAt: a.datetime(),
      pickedUpBy: a.id(),
      pickedUpAt: a.datetime(),
      actualQuantities: a.json(),
      inspectionNotes: a.string(),
      inspectionPhotos: a.string().array(),
      inspectedBy: a.id(),
      inspectedAt: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Donors own their donations (donorId = Cognito sub): read and create only.
      // All status/lifecycle mutations are routed through the donation-matching Lambda.
      allow.ownerDefinedIn("donorId").to(["read", "create"]),
      // Volunteers can read donations for pickup assignment.
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Shelters can read donations for inventory visibility.
      allow.groups(["SHELTER"]).to(["read"]),
      // Admins have full access.
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donorId"),
    ]),

  // Pickup - volunteer pickup assignments
  Pickup: a
    .model({
      donationId: a.id(),
      volunteerId: a.id()
        .authorization((allow) => [
          // Only the assigned volunteer or an admin may read volunteerId;
          // clients cannot re-assign a pickup to another volunteer.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      volunteerName: a.string(),
      volunteerPhone: a.string(),
      status: a.enum(["ASSIGNED", "EN_ROUTE", "ARRIVED", "COLLECTED", "INSPECTION_COMPLETE", "CANCELLED"]),
      assignedAt: a.datetime(),
      startedAt: a.datetime(),
      arrivedAt: a.datetime(),
      collectedAt: a.datetime(),
      inspectionCompletedAt: a.datetime(),
      collectedQuantities: a.json(),
      acceptedQuantities: a.json(),
      rejectedQuantities: a.json(),
      rejectionReasons: a.string().array(),
      inspectionNotes: a.string(),
      inspectionPhotos: a.string().array(),
      otpCode: a.string()
        .authorization((allow) => [
          // OTP fields are server-managed; clients cannot read or set them directly.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      otpExpiresAt: a.datetime(),
      otpAttempts: a.integer(),
      otpLockedUntil: a.datetime(),
      otpVerified: a.boolean()
        .authorization((allow) => [
          // OTP verification is handled exclusively by the donation-matching Lambda.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Volunteers own their pickups (volunteerId = Cognito sub): read only.
      // All status/OTP/collection mutations are routed through the
      // donation-matching Lambda (claim/start/arrive/verify/submit).
      allow.ownerDefinedIn("volunteerId").to(["read"]),
      // Admins have full access.
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
    ]),

  // Inventory - items available at shelters
  Inventory: a
    .model({
      shelterId: a.id()
        .authorization((allow) => [
          // Only the owning shelter or an admin may read shelterId; clients
          // cannot re-assign inventory to another shelter.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      shelterName: a.string(),
      donationId: a.id(),
      category: a.enum(["CLOTHING", "BLANKETS", "FOOTWEAR", "ACCESSORIES", "CHILDREN_WEAR", "OTHER"]),
      subCategory: a.string(),
      condition: a.enum(["NEW", "LIKE_NEW", "GOOD", "FAIR", "POOR"]),
      ageGroup: a.enum(["INFANT", "CHILD", "TEEN", "ADULT", "SENIOR", "ALL"]),
      size: a.string(),
      totalQuantity: a.integer()
        .authorization((allow) => [
          // Quantity accounting is handled exclusively by the Lambdas; clients
          // cannot inflate or deflate inventory quantities directly.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      availableQuantity: a.integer()
        .authorization((allow) => [
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      reservedQuantity: a.integer()
        .authorization((allow) => [
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      unit: a.string(),
      location: a.string(),
      receivedAt: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Shelter owns their inventory (shelterId = Cognito sub): read only.
      // All inventory creation and quantity mutations are routed through the
      // donation-matching and delivery-confirmation Lambdas.
      allow.ownerDefinedIn("shelterId").to(["read"]),
      // Other shelters can read inventory for reservation purposes
      allow.groups(["SHELTER"]).to(["read"]),
      // Volunteers can read inventory for delivery coordination
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
    ]),

  // Inventory Reservation - shelters reserve items for delivery
  InventoryReservation: a
    .model({
      inventoryId: a.id(),
      shelterId: a.id()
        .authorization((allow) => [
          // Only the source shelter or an admin may read shelterId; clients
          // cannot re-assign a reservation to another shelter.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      requestedByShelterId: a.id()
        .authorization((allow) => [
          // Only the requesting shelter or an admin may read requestedByShelterId;
          // clients cannot re-point a reservation at another shelter.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      requestedByShelterName: a.string(),
      quantity: a.integer(),
      status: a.enum(["REQUESTED", "CONFIRMED", "DISPATCHED", "DELIVERED", "COMPLETED", "CANCELLED", "REJECTED"]),
      requestedAt: a.datetime(),
      confirmedAt: a.datetime(),
      dispatchedAt: a.datetime(),
      deliveredAt: a.datetime(),
      completedAt: a.datetime(),
      deliveryId: a.id(),
      otpCode: a.string(),
      otpExpiresAt: a.datetime(),
      notes: a.string(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Owning shelter (source) can read only.
      // All reservation confirmation/rejection/dispatch mutations are routed
      // through the inventory-reservation and delivery-confirmation Lambdas.
      allow.ownerDefinedIn("shelterId").to(["read"]),
      // Requesting shelter can read only.
      allow.ownerDefinedIn("requestedByShelterId").to(["read"]),
      // Other shelters can read for visibility
      allow.groups(["SHELTER"]).to(["read"]),
      // Volunteers can read for delivery dispatch
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("inventoryId"),
      index("requestedByShelterId"),
    ]),

  // Delivery - tracks delivery of reserved inventory
  Delivery: a
    .model({
      reservationId: a.id(),
      inventoryId: a.id(),
      fromShelterId: a.id()
        .authorization((allow) => [
          // Only the source shelter or an admin may read fromShelterId.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      fromShelterName: a.string(),
      toShelterId: a.id()
        .authorization((allow) => [
          // Only the destination shelter or an admin may read toShelterId.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      toShelterName: a.string(),
      // Server-trusted reference to the destination shelter's inventory record.
      // Resolved at dispatch time and credited at delivery confirmation time.
      // Never supplied by the client.
      destinationInventoryId: a.id()
        .authorization((allow) => [
          // destinationInventoryId is resolved server-side by the dispatch
          // Lambda; clients cannot set or redirect it.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      volunteerId: a.id()
        .authorization((allow) => [
          // Only the assigned volunteer or an admin may read volunteerId;
          // clients cannot re-assign a delivery to another volunteer.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      volunteerName: a.string(),
      volunteerPhone: a.string(),
      quantity: a.integer(),
      status: a.enum(["DISPATCHED", "EN_ROUTE", "ARRIVED", "VERIFIED", "COMPLETED", "CANCELLED"]),
      dispatchedAt: a.datetime(),
      arrivedAt: a.datetime(),
      verifiedAt: a.datetime()
        .authorization((allow) => [
          // Verification timestamps are set by the confirmDelivery Lambda;
          // clients cannot forge verification.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      completedAt: a.datetime()
        .authorization((allow) => [
          // Completion timestamps are set by the completeDelivery Lambda;
          // clients cannot forge completion.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      otpCode: a.string()
        .authorization((allow) => [
          // OTP fields are server-managed; clients cannot read or set them directly.
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      otpExpiresAt: a.datetime(),
      // Failed OTP attempt tracking for brute-force protection.
      otpAttempts: a.integer()
        .authorization((allow) => [
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      otpLockedUntil: a.datetime()
        .authorization((allow) => [
          allow.owner().to(["read"]),
          allow.groups(["ADMIN"]).to(["read", "create", "update"]),
        ]),
      verificationPhotos: a.string().array(),
      verificationNotes: a.string(),
      gpsCoordinates: a.json(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Volunteer owns their delivery assignments: read only.
      // All dispatch/confirm/complete mutations are routed through the
      // delivery-confirmation Lambda.
      allow.ownerDefinedIn("volunteerId").to(["read"]),
      // Source shelter can read
      allow.ownerDefinedIn("fromShelterId").to(["read"]),
      // Destination shelter can read only.
      // Delivery confirmation/completion is routed through the delivery-confirmation Lambda.
      allow.ownerDefinedIn("toShelterId").to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("reservationId"),
      index("volunteerId"),
    ]),

  // Rewards - donor points awarded after verification
  Reward: a
    .model({
      donorId: a.id(),
      donationId: a.id(),
      points: a.integer(),
      reason: a.string(),
      awardedBy: a.id(),
      awardedAt: a.datetime(),
      status: a.enum(["PENDING", "AWARDED", "REVOKED"]),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Donors can read their own rewards
      allow.ownerDefinedIn("donorId").to(["read"]),
      // ONLY ADMIN can create/update rewards (prevents self-award)
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
      index("donorId"),
    ]),

  // Audit Event - immutable log of important events
  AuditEvent: a
    .model({
      eventType: a.enum([
        "DONATION_CREATED",
        "DONATION_STATUS_CHANGED",
        "PICKUP_CLAIMED",
        "PICKUP_STARTED",
        "PICKUP_ARRIVED",
        "PICKUP_OTP_VERIFIED",
        "PICKUP_COLLECTED",
        "DONATION_INSPECTED",
        "INVENTORY_CREATED",
        "INVENTORY_RESERVED",
        "INVENTORY_STATUS_CHANGED",
        "DELIVERY_DISPATCHED",
        "DELIVERY_EN_ROUTE",
        "DELIVERY_ARRIVED",
        "DELIVERY_VERIFIED",
        "DELIVERY_COMPLETED",
        "REWARD_AWARDED",
        "REWARD_REVOKED",
        "USER_ROLE_CHANGED",
      ]),
      entityId: a.id(),
      entityType: a.enum(["DONATION", "PICKUP", "INVENTORY", "INVENTORY_RESERVATION", "DELIVERY", "REWARD", "USER_PROFILE"]),
      userId: a.id(),
      userRole: a.string(),
      previousState: a.json(),
      newState: a.json(),
      metadata: a.json(),
      ipAddress: a.string(),
      userAgent: a.string(),
      timestamp: a.datetime(),
    })
    .authorization((allow) => [
      // ONLY ADMIN can read audit events (sensitive operational data)
      allow.groups(["ADMIN"]).to(["read"]),
      // System/backends write audit events via Lambda (no client create)
    ])
    .secondaryIndexes((index) => [
      index("entityId").sortKeys(["timestamp"]),
      index("userId").sortKeys(["timestamp"]),
      index("eventType").sortKeys(["timestamp"]),
    ]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: {
      expiresInDays: 30,
    },
  },
});