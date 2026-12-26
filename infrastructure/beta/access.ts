export function localIdentity(body: unknown) {
  if (
    !body ||
    typeof body !== 'object' ||
    !('email' in body) ||
    !('displayName' in body)
  )
    return false;
  return ['Alex', 'Sam'].some(
    (name) =>
      body.displayName === name &&
      body.email === name.toLowerCase() + '@beta.test',
  );
}

export function betaCookie(header = '') {
  return (
    header
      .split(';')
      .map((pair) => pair.trim())
      .find((pair) => pair.startsWith('kompass-beta='))
      ?.replace(/^kompass-beta=/, 'kompass-session=') ?? ''
  );
}
