#!/bin/sh
# Plays the first minutes of the build in dist/ the way GitHub Pages serves it: the opening, a landing, a scene, and the clock that starts afterwards.
#   npm run build && sh tools/checks/smoke.sh [low|high]      pictures in .cache/shots. Two minutes, more on a busy computer. Fails when a step fails.
cd "$(dirname "$0")/../.." || exit 1
ON='eval:(async()=>{const q=s=>document.querySelector(s),on=s=>{const b=q(s);return b?.offsetParent&&b.ariaDisabled!=="true"?(b.click(),true):false};for(let i=0;i<900&&!q(".dial");i++){on(".meet .btn.gold")||on(".result .btn.gold")||on(".scene .btn.gold")||on(".option .choose")||on(".tactic .choose");await new Promise(r=>setTimeout(r,150))}while(on(".meet .btn.gold"))await new Promise(r=>setTimeout(r,300));return q(".time")?.innerText})()'
NOW='eval:document.querySelector(".time .date")?.innerText'
node tools/checks/serve.mjs 4182 & P=$!; sleep 0.7
S=.cache/shots; mkdir -p $S; L=$(mktemp)
timeout 560 node tools/walk.mjs --url=http://127.0.0.1:4182/carillon/ --out=$S --size=1280x720 --quality=${1:-low} 'until:.t-mast' 'key:Enter' 'wait:900' 'key:Enter' 'until:.t-tale' 'key:Escape' 'until:.meet .btn.gold' 'key:Enter' 'until:.advice .say' 'wait:4000' 'eval:document.querySelector(".advice .say").click()' 'wait:1500' 'key:Enter' 'wait:6000' 'shot:smoke-landing' "$ON" 'wait:3000' "$NOW" 'wait:4000' "$NOW" 'shot:smoke-clock' > "$L" 2>&1; CODE=$?
kill $P; grep -v "^   at async" "$L"
[ $CODE -ne 0 ] || grep -q 'Week 1' "$L" || { echo 'The clock never appeared.'; CODE=1; }
rm -f "$L"; exit $CODE
