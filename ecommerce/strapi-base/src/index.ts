import type { Core } from "@strapi/strapi";

const PRODUCT_RECORD_LAYOUT_KEY =
  "plugin_content_manager_configuration_content_types::api::product-record.product-record";
const SHARED_OWNERS_LABEL = "Comptes partagés via QR";
const SHARED_OWNERS_DESCRIPTION =
  "Comptes supplémentaires autorisés à consulter ce dossier après scan du QR code. Le propriétaire principal reste inchangé.";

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

export default {
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await ensureProductRecordSharedOwnersLayout(strapi);
  },
};
