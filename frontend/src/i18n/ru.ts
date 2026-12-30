/**
 * The Russian catalogue, loaded on demand by `loadMessages("ru")` (see `catalogue.ts`). Importing this file
 * anywhere in the app's main code would put Russian back into the main bundle; only `catalogue.ts` and tests
 * import it.
 */
import type { En } from "./catalogue";
import { ru as auth } from "./messages/ru/auth";
import { ru as chess } from "./messages/ru/chess";
import { ru as common } from "./messages/ru/common";
import { ru as design } from "./messages/ru/design";
import { ru as pgnImport } from "./messages/ru/import";
import { ru as insights } from "./messages/ru/insights";
import { ru as landing } from "./messages/ru/landing";
import { ru as library } from "./messages/ru/library";
import { ru as settings } from "./messages/ru/settings";
import { ru as sharing } from "./messages/ru/sharing";
import { ru as studio } from "./messages/ru/studio";
import { ru as video } from "./messages/ru/video";
import type { Russian } from "./types";

/** Every Russian area, matching `AREAS` in `catalogue.ts`. */
export const RU_AREAS = {
  common,
  auth,
  landing,
  library,
  pgnImport,
  chess,
  studio,
  sharing,
  video,
  insights,
  settings,
  design,
} as const;

export const ru: Russian<En> = {
  ...common,
  ...auth,
  ...landing,
  ...library,
  ...pgnImport,
  ...chess,
  ...studio,
  ...sharing,
  ...video,
  ...insights,
  ...settings,
  ...design,
};
