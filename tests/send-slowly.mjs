/** Sends a file over about two seconds, so that a check can watch the progress bar move. */
export async function sendSlowly(res, file) {
  const size = Math.ceil(file.length / 20);
  for (let at = 0; at < file.length; at += size) { res.write(file.subarray(at, at + size)); await new Promise((r) => setTimeout(r, 100)); }
  res.end();
}
