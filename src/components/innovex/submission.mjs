export async function submitInnovexApplication(payload, fetcher = fetch) {
  const response = await fetcher('/api/innovex', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  let result;
  try { result = await response.json(); }
  catch { throw new Error('The submission service returned an unreadable response. Your answers are still here; retry safely.'); }
  if (!response.ok || !result.success) {
    const error = new Error(result.message || 'Submission failed. Please try again.');
    error.code = result.code;
    error.errors = result.errors;
    throw error;
  }
  if (result.submission?.status !== 'saved' || !result.emailDelivery || typeof result.emailDelivery.complete !== 'boolean') {
    throw new Error('The submission service could not confirm the saved application and email status. Keep this form open and retry.');
  }
  return result;
}

export function getEmailDeliveryView(result) {
  const complete = result?.submission?.status === 'saved' && result?.emailDelivery?.complete === true;
  return {
    complete,
    canRetry: !complete && result?.emailDelivery?.manualReviewRequired !== true,
    manualReviewRequired: result?.emailDelivery?.manualReviewRequired === true,
  };
}
