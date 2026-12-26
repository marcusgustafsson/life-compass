/* global exports, fetch, AbortSignal */
exports.handler = async (event) => {
  const token = event.request.validationData?.invitation;
  const email = event.request.userAttributes?.email;
  if (
    event.triggerSource !== 'PreSignUp_SignUp' ||
    typeof token !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    typeof email !== 'string' ||
    !email
  )
    throw new Error('Invitation required');
  const { createHash } = await import('node:crypto');
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const proof = hash(hash(token) + ':' + email.toLowerCase());
  const response = await fetch('https://samtid.app/api/invitation-check', {
    headers: { Authorization: 'Bearer ' + proof },
    redirect: 'error',
    signal: AbortSignal.timeout(2500),
  });
  if (response.status !== 204) throw new Error('Invitation required');
  return event;
};
