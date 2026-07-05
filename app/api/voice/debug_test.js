const fetch = require('node-fetch');

async function test() {
  try {
    const res = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=Hello+from+the+voice');
    console.log('Status:', res.status);
    console.log('Headers:', res.headers.raw());
    const buffer = await res.buffer();
    console.log('Buffer length:', buffer.length);
  } catch (e) {
    console.error('Error:', e);
  }
}

test();
