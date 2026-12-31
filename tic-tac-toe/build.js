// Puts the parts in src/ together into the three files that people use:
//   tictactoe_lab.html   open it in a browser
//   tictactoe_ai.js      run it in a terminal
//   play.html            play against the one saved model in model.json, the same for everybody
// Run it after you change anything in src/:   node build.js
const fs = require('fs'), path = require('path');
const part = name => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8');

function build() {
  const code = part('model.js') + part('lab.js').replace('/*LAB*/', () => part('data_and_arena.js'));
  if (code.includes('</script')) throw new Error('The code must not contain a closing script tag.');
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tic-tac-toe AI lab</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
${part('style.css')}</style></head><body>${part('icons.svg.html')}${part('lab.html')}<script>
${code}
</script></body></html>
`;
  // The saved model never changes, so its count is the same on every computer
  const net = JSON.parse(fs.readFileSync(path.join(__dirname, 'model.json'), 'utf8')), count = new Function(part('model.js') + ';return everyGame')()({ H: 48, ...net });
  const play = part('play.html').replaceAll('/*GAMES*/', count.games).replaceAll('/*LOST*/', count.lost).replace('/*MODEL*/', () => part('model.js').trim()).replace('/*NET*/', () => JSON.stringify(net));
  return { 'play.html': play, 'tictactoe_lab.html': html, 'tictactoe_ai.js': part('terminal_top.js') + part('model.js').trimEnd() + '\n' + part('terminal.js') };
}
if (require.main === module) for (const [name, text] of Object.entries(build())) { fs.writeFileSync(path.join(__dirname, name), text); console.log(`Wrote ${name}`); }
module.exports = build;
