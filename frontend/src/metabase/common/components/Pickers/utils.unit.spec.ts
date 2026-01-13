import { setupEnterpriseTest } from "__support__/enterprise";
import { PLUGIN_TENANTS } from "metabase/plugins";

import {
  getDisabledReasonForSavingModel,
  getNamespaceForItem,
  isItemInCollectionOrItsDescendants,
  isNamespaceRoot,
  shouldDisableItemForSavingModel,
} from "./utils";

setupEnterpriseTest();

describe("isNamespaceRoot", () => {
  it("should return true for tenant root", () => {
    const item = {
      id: "tenant",
      name: "Shared collections",
      model: "collection" as const,
      namespace: "shared-tenant-collection" as const,
    };

    expect(isNamespaceRoot(item)).toBe(true);
  });

  it("should return false for regular collections", () => {
    const item = {
      id: 1,
      name: "My Collection",
      model: "collection" as const,
      location: "/",
    };

    expect(isNamespaceRoot(item)).toBe(false);
  });

  it("should return false for root collection", () => {
    const item = {
      id: "root",
      name: "Our Analytics",
      model: "collection" as const,
      location: "/",
    };

    expect(isNamespaceRoot(item)).toBe(false);
  });

  it("should return false for tenant sub-collections", () => {
    const item = {
      id: 123,
      name: "Tenant Sub-Collection",
      model: "collection" as const,
      namespace: "shared-tenant-collection" as const,
      location: "/tenant/",
    };

    expect(isNamespaceRoot(item)).toBe(false);
  });
});

describe("shouldDisableItemForSavingModel", () => {
  const tenantRoot = {
    id: "tenant",
    name: "Shared collections",
    model: "collection" as const,
    namespace: "shared-tenant-collection" as const,
  };

  const regularCollection = {
    id: 1,
    name: "My Collection",
    model: "collection" as const,
    location: "/",
  };

  const tenantSubCollection = {
    id: 123,
    name: "Tenant Sub-Collection",
    model: "collection" as const,
    namespace: "shared-tenant-collection" as const,
    location: "/tenant/",
  };

  it("should return true for tenant root when savingModel is not 'collection'", () => {
    expect(shouldDisableItemForSavingModel(tenantRoot, undefined)).toBe(true);
    expect(shouldDisableItemForSavingModel(tenantRoot, null)).toBe(true);
  });

  it("should return false for tenant root when saving a collection", () => {
    expect(shouldDisableItemForSavingModel(tenantRoot, "collection")).toBe(
      false,
    );
  });

  it("should return false for regular collections regardless of savingModel", () => {
    expect(shouldDisableItemForSavingModel(regularCollection, undefined)).toBe(
      false,
    );
    expect(shouldDisableItemForSavingModel(regularCollection, null)).toBe(
      false,
    );
    expect(
      shouldDisableItemForSavingModel(regularCollection, "collection"),
    ).toBe(false);
  });

  it("should return false for tenant sub-collections regardless of savingModel", () => {
    expect(
      shouldDisableItemForSavingModel(tenantSubCollection, undefined),
    ).toBe(false);
    expect(shouldDisableItemForSavingModel(tenantSubCollection, null)).toBe(
      false,
    );
  });
});

describe("getDisabledReasonForSavingModel", () => {
  const tenantRoot = {
    id: "tenant",
    name: "Shared collections",
    model: "collection" as const,
    namespace: "shared-tenant-collection" as const,
  };

  const regularCollection = {
    id: 1,
    name: "My Collection",
    model: "collection" as const,
    location: "/",
  };

  it("should return reason for disabled tenant root when savingModel is not 'collection'", () => {
    const reason = getDisabledReasonForSavingModel(tenantRoot, undefined);

    expect(reason).toBeDefined();
    expect(reason).toContain("tenant root collection");
  });

  it("should return undefined for enabled items", () => {
    expect(
      getDisabledReasonForSavingModel(regularCollection, undefined),
    ).toBeUndefined();
    expect(
      getDisabledReasonForSavingModel(tenantRoot, "collection"),
    ).toBeUndefined();
  });
});

describe("getNamespaceForItem", () => {
  it("should return shared tenant namespace for tenant root", () => {
    const item = {
      id: "tenant",
      namespace: "shared-tenant-collection" as const,
    };

    expect(getNamespaceForItem(item)).toBe(
      PLUGIN_TENANTS.SHARED_TENANT_NAMESPACE,
    );
  });

  it("should return the item namespace for regular collections with namespace", () => {
    const item = {
      id: 123,
      namespace: "shared-tenant-collection" as const,
    };

    expect(getNamespaceForItem(item)).toBe("shared-tenant-collection");
  });

  it("should return the item namespace for snippet collections", () => {
    const item = {
      id: 456,
      namespace: "snippets" as const,
    };

    expect(getNamespaceForItem(item)).toBe("snippets");
  });

  it("should return undefined for regular collections without namespace", () => {
    const item = {
      id: 789,
      namespace: undefined,
    };

    expect(getNamespaceForItem(item)).toBeUndefined();
  });

  it("should return undefined for null item", () => {
    expect(getNamespaceForItem(null)).toBeUndefined();
  });

  it("should return undefined for undefined item", () => {
    expect(getNamespaceForItem(undefined)).toBeUndefined();
  });

  it("should return undefined for root collection", () => {
    const item = {
      id: "root",
      namespace: undefined,
    };

    expect(getNamespaceForItem(item)).toBeUndefined();
  });
});

describe("isItemInCollectionOrItsDescendants", () => {
  it("returns false when collectionId is undefined", () => {
    const item = {
      id: 1,
      effective_location: "/2/3",
      location: "/2/3",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, undefined)).toBe(false);
  });

  it("returns true when item.id matches collectionId", () => {
    const item = {
      id: 5,
      effective_location: "/2/3",
      location: "/2/3",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 5)).toBe(true);
  });

  it("returns false when item.id does not match and is not a descendant", () => {
    const item = {
      id: 10,
      effective_location: "/2/3",
      location: "/2/3",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 5)).toBe(false);
  });

  it("returns true when item is a descendant (collectionId in effective_location)", () => {
    const item = {
      id: 10,
      effective_location: "/2/5/8",
      location: "/2/5/8",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 5)).toBe(true);
  });

  it("returns true when item is a nested descendant", () => {
    const item = {
      id: 20,
      effective_location: "/1/2/3/4/5",
      location: "/1/2/3/4/5",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 3)).toBe(true);
  });

  it("uses location as fallback when effective_location is undefined", () => {
    const item = {
      id: 10,
      effective_location: undefined,
      location: "/2/5/8",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 5)).toBe(true);
  });

  it("does not match partial IDs in location path", () => {
    const item = {
      id: 100,
      effective_location: "/12/123/1234",
      model: "collection" as const,
      name: "Test",
    };
    expect(isItemInCollectionOrItsDescendants(item, 1)).toBe(false);
    expect(isItemInCollectionOrItsDescendants(item, 12)).toBe(true);
    expect(isItemInCollectionOrItsDescendants(item, 123)).toBe(true);
  });
});
