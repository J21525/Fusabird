import { LATEST_RELEASE_API } from '../config/about.js';

// Asks GitHub for the latest published version. Only called when an administrator presses the button.
export const getLatestVersion = async () => {
  let response;
  try {
    response = await fetch(LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, referrerPolicy: 'no-referrer' });
  } catch (error) {
    throw new Error("Couldn't connect to GitHub.", { cause: error });
  }
  const version = response.ok ? /^v(\d+\.\d+\.\d+)$/.exec((await response.json()).tag_name)?.[1] : null;
  if (!version) throw new Error("GitHub didn't return the latest version. Try again later.");
  return version;
};
