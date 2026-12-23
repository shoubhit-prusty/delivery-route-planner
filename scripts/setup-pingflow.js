// Creates the two message templates in PingFlow. Run once: npm run setup:pingflow
import { config } from '../src/config.js';
import { DELIVERED, ON_THE_WAY } from '../src/notifications/outbox.js';

if (!config.pingflowUrl || !config.pingflowApiKey) {
  console.error('Set PINGFLOW_URL and PINGFLOW_API_KEY in .env first.');
  process.exit(1);
}

const templates = [
  {
    name: ON_THE_WAY,
    channel: 'email',
    subject: 'Your order is on the way',
    body: '<p>Hi {{customerName}}, your {{storeName}} order has left the store. It should arrive in about {{minutesAway}} minutes.</p>',
  },
  {
    name: DELIVERED,
    channel: 'email',
    subject: 'Your order was delivered',
    body: '<p>Hi {{customerName}}, your {{storeName}} order was delivered. Enjoy!</p>',
  },
];

for (const template of templates) {
  const response = await fetch(`${config.pingflowUrl}/v1/templates`, {
    method: 'POST',
    headers: { 'x-api-key': config.pingflowApiKey, 'content-type': 'application/json' },
    body: JSON.stringify(template),
  });
  if (response.ok) console.log(`Created ${template.name}`);
  else if (response.status === 409) console.log(`${template.name} already exists`);
  else {
    console.error(`${template.name}: ${response.status} ${await response.text()}`);
    process.exitCode = 1;
  }
}
