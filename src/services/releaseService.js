import { LATEST_RELEASE_API } from '../config/about.js';
import { t } from '../i18n/index.js';

// Asks GitHub for the latest published version. Only called when an administrator presses the button.
export const getLatestVersion = async () => {
  let response;
  try {
    response = await fetch(LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, referrerPolicy: 'no-referrer' });
  } catch (error) {
    throw new Error(t("Couldn't connect to GitHub."), { cause: error });
  }
  const version = response.ok ? /^v(\d+\.\d+\.\d+)$/.exec((await response.json()).tag_name)?.[1] : null;
  if (!version) throw new Error(t("GitHub didn't return the latest version. Try again later."));
  return version;
};
