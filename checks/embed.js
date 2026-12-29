const fs = require('node:fs');
const path = require('node:path');
function embedFonts(css) {
  return css.replace(/url\("(fonts\/[\w-]+\.woff2)"\)/g, (_, file) =>
    'url("data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname,'..',file)).toString('base64') + '")'
  ) + '\n/* ' + fs.readFileSync(path.join(__dirname,'../fonts/OFL.txt'),'utf8') + ' */';
}
module.exports = { embedFonts };
