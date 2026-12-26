/** Fixed loopback target: the browser upgrades on the frontend's own origin.
 * Next forwards the original Origin and Cookie headers; backend admission stays authoritative.
 */
const config = {
  async rewrites() {
    return [{ source: "/ws", destination: "http://127.0.0.1:8000/ws" }];
  },
};
export default config;
