// Makes the backup file of a made-up browser shop for the move test (drive.cjs move): the same
// shape as Settings > Backup writes (ui/src/lib/backup.ts), locked the same way (ui/src/lib/lock.ts).
// It is as big as a shop with hundreds of photos, because big files once closed the window.
// No shop id and no move secret inside, so the app never asks the real site to move anything.
const { webcrypto: w, randomBytes } = require('crypto');
const fs = require('fs');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
// A picture with its own bytes after the end mark: shown as usual, different in every listing.
const photo = () => 'data:image/png;base64,' + Buffer.concat([PNG, randomBytes(60_000)]).toString('base64');
module.exports = async (file, password, shop, item, count = 12) => {
  const products = Array.from({ length: count }, (_, i) => ({
    title: i ? `Moved item ${i}` : item, description: 'A test listing for the move from the browser to the app.', price_hot: '', category: 'jewelry',
    cover_image: photo(), kind: i === 1 ? 'digital' : 'physical', shipping_hot: '', stock: i === 1 ? null : 5, ships_to: [], processing_days: 3, price_fiat: String(20 + i),
    shipping_fiat: i === 1 ? '' : '0', images: [photo()], options: [], section: '', featured: false, tags: ['test'], personalization: '', personalization_required: false,
    option_prices: [], option_stock: [], shipping_extra_fiat: '', ship_rates: [], extra_personalization: [], price_on: [], stock_on: [], personalization_price: '', more: '',
    ...(i === 1 ? { files: [{ name: 'pattern.pdf', mime: 'application/pdf', data: randomBytes(300_000).toString('base64') }] } : {}),
  }));
  const shopCopy = {
    kind: 'peercraft-shop-backup', version: 2, saved: Date.now(), products,
    store: { name: shop, description: 'Opened in the browser.', wallet_address: '', logo: photo(), currency: 'USD', card_link: '', paypal_me: 'wintestshop', banner: '', tagline: '', location: '',
      announcement: '', policies: '', sections: [], pickup: '', discounts: [], sale_percent: 0, sale_until: 0, sale_from: 0, sale_countries: [], vacation: false, vacation_note: '', custom_orders: false,
      min_order: '', bundles: [], offers: [], sets: [], free_ship_over: '', free_ship_countries: [], ship_upgrades: [], gift_wrap_price: '', more: '' },
    sales: [{ time: Date.now() - 86_400_000, product: item, quantity: 1, choices: [], personalization: '', method: 'paypal', price: '20', shipping: '0', currency: 'USD', discount: 0, country: '', contact: '', address: '', delivered: true }],
    messages: [], local: { 'peercraft.wintest': 'kept' },
    filler: 'x'.repeat(125_000_000),
  };
  const salt = randomBytes(16), iv = randomBytes(12);
  const base = await w.subtle.importKey('raw', Buffer.from(password), 'PBKDF2', false, ['deriveKey']);
  const key = await w.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const data = Buffer.from(await w.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(JSON.stringify(shopCopy))));
  fs.writeFileSync(file, JSON.stringify({ kind: 'peercraft-locked-backup', v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64') }));
  return shopCopy;
};
