# apiko-skills

Agent skills for [APIKO](https://apiko.app/), one API key for image, video and text models. The package currently ships one skill:

- **apiko-media**: create or edit images and generate videos. It submits the job, polls until it finishes, uploads local reference files, checks the cost before paid jobs and saves the result. The bundled script uses only the Python standard library.

## Install

Pi:

```bash
pi install npm:apiko-skills
```

Claude Code and other agents that read `SKILL.md`:

```bash
mkdir -p ~/.claude/skills && cp -r node_modules/apiko-skills/apiko-media ~/.claude/skills/
```

Then set your key in the environment (never paste it into the chat):

```bash
export APIKO_API_KEY=sk-...
```

Create a key at [apiko.app](https://apiko.app/). Billing is pay as you go from $5, with no subscription, and failed tasks are refunded.

## Models the skill knows

| Need | Model |
|---|---|
| Edit or combine photos | [Nano Banana 2.1](https://apiko.app/models/nano-banana-2.1) |
| Text to image, posters, text rendering | [GPT Image 2.5 Sunburst](https://apiko.app/models/gpt-image-2.5-sunburst) |
| Text or image to video | [Wan 3.0 image-to-video](https://apiko.app/models/wan3.0-image-to-video), [Seedance 2.5](https://apiko.app/models/seedance-2.5) |
| Video from reference images and clips | [Wan 3.0 reference-to-video](https://apiko.app/models/wan3.0-reference-video) |

Live prices and availability for every model are on the [model marketplace](https://apiko.app/models). Request fields are in the [API docs](https://apiko.app/docs).

## Prefer MCP?

The same image and video tools are available as an MCP server for Claude Code, Codex, Cursor and Claude Desktop: [`apiko-mcp`](https://www.npmjs.com/package/apiko-mcp) ([setup guide](https://apiko.app/mcp)).

## License

MIT
