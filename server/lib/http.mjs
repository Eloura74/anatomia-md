// Reponses et lecture des en-tetes.
export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
export const fail = (status, error) => json({ error }, status);
export const bearer = request => request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
