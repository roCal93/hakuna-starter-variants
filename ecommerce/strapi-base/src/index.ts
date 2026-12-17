import type { Core } from "@strapi/strapi";

const PRODUCT_RECORD_LAYOUT_KEY =
  "plugin_content_manager_configuration_content_types::api::product-record.product-record";
const ORDER_LAYOUT_KEY =
  "plugin_content_manager_configuration_content_types::api::order.order";
const SHARED_OWNERS_LABEL = "Comptes partagés via QR";
const SHARED_OWNERS_DESCRIPTION =
  "Comptes supplémentaires autorisés à consulter ce dossier après scan du QR code. Le propriétaire principal reste inchangé.";
const ORDER_TRACKING_FIELDS = [
  {
    name: "trackingNumber",
    label: "Numéro de suivi",
    description: "Numéro de suivi affiché au client dans le détail de commande.",
  },
  {
    name: "trackingUrl",
    label: "URL de suivi",
    description:
      "Lien HTTP(S) vers le suivi transporteur, ouvert lorsque le client clique sur le numéro.",
  },
] as const;

type LayoutField = {
  name?: string;
  size?: number;
};

type ContentManagerConfiguration = {
  metadatas?: Record<
    string,
    {
      edit?: {
        label?: string;
        description?: string;
        visible?: boolean;
        editable?: boolean;
        mainField?: string;
      };
      list?: {
        label?: string;
        searchable?: boolean;
        sortable?: boolean;
      };
    }
  >;
  layouts?: {
    edit?: LayoutField[][];
  };
};

async function ensureProductRecordSharedOwnersLayout(strapi: Core.Strapi) {
  try {
    const db = strapi.db.connection;
    const entry = await db("strapi_core_store_settings")
      .select("value")
      .where({ key: PRODUCT_RECORD_LAYOUT_KEY })
      .first();

    if (!entry?.value) return;

    const configuration = JSON.parse(
      entry.value
    ) as ContentManagerConfiguration;
    const editLayout = configuration.layouts?.edit;
    if (!editLayout?.length) return;

    const nextEditLayout = [...editLayout];
    let hasLayoutChanges = false;
    const hasSharedOwners = nextEditLayout.some((row) =>
      row.some((field) => field.name === "sharedOwners")
    );

    if (!hasSharedOwners) {
      const ownerIndex = nextEditLayout.findIndex((row) =>
        row.some((field) => field.name === "owner")
      );
      nextEditLayout.splice(
        ownerIndex === -1 ? nextEditLayout.length : ownerIndex + 1,
        0,
        [{ name: "sharedOwners", size: 12 }]
      );
      hasLayoutChanges = true;
    }

    const existingMetadata = configuration.metadatas?.sharedOwners;
    const hasMetadataChanges =
      existingMetadata?.edit?.label !== SHARED_OWNERS_LABEL ||
      existingMetadata?.edit?.description !== SHARED_OWNERS_DESCRIPTION ||
      existingMetadata?.edit?.visible !== true ||
      existingMetadata?.edit?.editable !== true ||
      existingMetadata?.edit?.mainField !== "username" ||
      existingMetadata?.list?.label !== SHARED_OWNERS_LABEL ||
      existingMetadata?.list?.searchable !== true ||
      existingMetadata?.list?.sortable !== false;

    if (!hasLayoutChanges && !hasMetadataChanges) return;

    configuration.layouts = {
      ...configuration.layouts,
      edit: nextEditLayout,
    };
    configuration.metadatas = {
      ...(configuration.metadatas ?? {}),
      sharedOwners: {
        ...existingMetadata,
        edit: {
          ...existingMetadata?.edit,
          label: SHARED_OWNERS_LABEL,
          description: SHARED_OWNERS_DESCRIPTION,
          visible: true,
          editable: true,
          mainField: "username",
        },
        list: {
          ...existingMetadata?.list,
          label: SHARED_OWNERS_LABEL,
          searchable: true,
          sortable: false,
        },
      },
    };

    await db("strapi_core_store_settings")
      .where({ key: PRODUCT_RECORD_LAYOUT_KEY })
      .update({ value: JSON.stringify(configuration) });
    strapi.log.info("[bootstrap] Updated product-record shared-owner layout");
  } catch (error) {
    strapi.log.error(
      "[bootstrap] Failed to update product-record shared-owner layout:",
      error
    );
  }
}

async function ensureOrderTrackingLayout(strapi: Core.Strapi) {
  try {
    const db = strapi.db.connection;
    const entry = await db("strapi_core_store_settings")
      .select("value")
      .where({ key: ORDER_LAYOUT_KEY })
      .first();

    if (!entry?.value) return;

    const configuration = JSON.parse(
      entry.value
    ) as ContentManagerConfiguration;
    const editLayout = configuration.layouts?.edit;
    if (!editLayout?.length) return;

    const nextEditLayout = [...editLayout];
    const missingFields = ORDER_TRACKING_FIELDS.filter(
      ({ name }) => !nextEditLayout.some((row) =>
        row.some((field) => field.name === name)
      )
    );
    if (missingFields.length) {
      const statusIndex = nextEditLayout.findIndex((row) =>
        row.some((field) => field.name === "status")
      );
      nextEditLayout.splice(
        statusIndex === -1 ? nextEditLayout.length : statusIndex + 1,
        0,
        missingFields.map(({ name }) => ({ name, size: 6 }))
      );
    }

    const nextMetadatas = { ...(configuration.metadatas ?? {}) };
    let hasMetadataChanges = false;
    for (const { name, label, description } of ORDER_TRACKING_FIELDS) {
      const existingMetadata = configuration.metadatas?.[name];
      const hasMetadataChanged =
        existingMetadata?.edit?.label !== label ||
        existingMetadata?.edit?.description !== description ||
        existingMetadata?.edit?.visible !== true ||
        existingMetadata?.edit?.editable !== true ||
        existingMetadata?.list?.label !== label ||
        existingMetadata?.list?.searchable !== true ||
        existingMetadata?.list?.sortable !== false;
      if (!hasMetadataChanged) continue;

      hasMetadataChanges = true;
      nextMetadatas[name] = {
        ...existingMetadata,
        edit: {
          ...existingMetadata?.edit,
          label,
          description,
          visible: true,
          editable: true,
        },
        list: {
          ...existingMetadata?.list,
          label,
          searchable: true,
          sortable: false,
        },
      };
    }

    if (!missingFields.length && !hasMetadataChanges) return;

    configuration.layouts = {
      ...configuration.layouts,
      edit: nextEditLayout,
    };
    configuration.metadatas = nextMetadatas;

    await db("strapi_core_store_settings")
      .where({ key: ORDER_LAYOUT_KEY })
      .update({ value: JSON.stringify(configuration) });
    strapi.log.info("[bootstrap] Updated order tracking fields layout");
  } catch (error) {
    strapi.log.error(
      "[bootstrap] Failed to update order tracking fields layout:",
      error
    );
  }
}

export default {
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await ensureProductRecordSharedOwnersLayout(strapi);
    await ensureOrderTrackingLayout(strapi);
  },
};
