// FlipChecker deal-save outcomes
//
// A save has more than two outcomes. Collapsing them into "success" told users
// a deal was saved when it only existed in this browser, or was rejected.

export const SAVE_STATUS = {
  CLOUD: 'cloud',          // stored in the user's dashboard
  LOCAL: 'local',          // stored in this browser only, NOT synced
  REJECTED: 'rejected',    // server refused (plan limit / forbidden), not stored anywhere
  FAILED: 'failed'         // could not store anywhere
};

/**
 * Decide what to do with a /api/deals response from the service worker proxy.
 * @param {object|null|undefined} response - { ok, status, data, error }
 * @returns {{ action: 'cloud'|'reject'|'fallback_local', message: string }}
 */
export function classifySaveResponse(response) {
  if (response && response.ok) {
    return { action: 'cloud', message: 'Deal saved to your dashboard' };
  }

  const status = response ? response.status : 0;
  const serverMessage = typeof response?.data?.error === 'string' ? response.data.error : null;

  // 403 = saved-deal limit on the current backend, 429 = older/rate-limit form.
  // Either way the server refused on purpose, so do NOT quietly save locally
  // and call it a success.
  if (status === 403 || status === 429) {
    return {
      action: 'reject',
      message: serverMessage || 'Deal limit reached. Upgrade to save more.'
    };
  }

  if (status === 401) {
    return {
      action: 'fallback_local',
      message: 'Session expired. Saved on this device only, sign in to sync.'
    };
  }

  // Network error, timeout, 5xx, bad payload
  return {
    action: 'fallback_local',
    message: 'Could not reach FlipChecker. Saved on this device only, not synced.'
  };
}
