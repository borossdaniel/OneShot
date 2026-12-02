#!/bin/bash
# Idea 6 (setup advisor): always-on context of one "Reply OK" turn in an empty folder (Claude Code, --model sonnet).
#   clean      = --setting-sources project --strict-mcp-config (what the benchmark uses)
#   user-nomcp = the machine's own settings, plugins, skills and hooks, but no MCP servers
#   user       = the machine's full setup (plugins, skills, hooks, MCP servers, connectors)
# Prints total prompt tokens (input + cache write + cache read) and Claude Code's cost figure.
D=$(mktemp -d)
cd "$D" || exit 1
for i in 1 2; do
  for mode in clean user-nomcp user; do
    case $mode in
      clean) extra=(--setting-sources project --strict-mcp-config) ;;
      user-nomcp) extra=(--strict-mcp-config) ;;
      user) extra=() ;;
    esac
    claude -p "Reply with the single word OK." --output-format json --model sonnet --no-session-persistence ${extra[@]+"${extra[@]}"} 2>/dev/null |
      node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s.trim().split("\n").pop());const u=j.usage||{};console.log([process.argv[1],process.argv[2],u.input_tokens+u.cache_creation_input_tokens+u.cache_read_input_tokens,u.cache_creation_input_tokens,u.cache_read_input_tokens,j.total_cost_usd.toFixed(4)].join("\t"))}catch(e){console.log(process.argv[1],"parse fail")}})' "$mode" "$i"
  done
done
