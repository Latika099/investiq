const http = require('http');
const https = require('https');

https.get('https://financialmodelingprep.com/stable/profile?symbol=MSFT&apikey=' + process.env.FMP_API_KEY, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('profile:', data));
});
