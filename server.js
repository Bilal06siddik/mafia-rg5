import { startHost, lanAddresses } from './server/host.js';

const { port, built } = await startHost({ port: Number(process.env.PORT) || 3001 });
console.log(`MAFIA RG5 multiplayer server listening on 0.0.0.0:${port}`);
if (built) {
  console.log(`\n  On this PC:        http://localhost:${port}`);
  for (const address of lanAddresses()) console.log(`  Same Wi-Fi/LAN:    http://${address}:${port}`);
}
