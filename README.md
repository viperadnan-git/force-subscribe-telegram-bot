<div align="center">

<img src="public/logo-round.svg" width="112" height="112" alt="">

# Force Subscribe

**A Telegram bot that asks people to join your channels and groups before they
can post or get in.**

</div>

**TLDR:** add the bot to your group as an admin, open its settings, and choose
what people have to join. It runs on Telegram's own servers, so there is
nothing to host.

## What it does

- **Guards groups and channels.** Name one or more channels or groups that
  people have to join first.
- **Deletes or mutes.** In each group, choose whether a post by someone who has
  not joined is deleted, or its author is muted. Either way they are shown
  where to join, and can post as soon as they have.
- **Checks people when they join a group**, if you switch it on: they are muted,
  or told in private, before they post.
- **Approves join requests**, if you switch it on. People ask to join through a
  link, and get in by themselves once they have joined your chats.
- **Makes exceptions.** Let someone post without joining, and find or unmute
  people by name, username or ID.
- **Stays out of the way.** If a check fails, people can post. It only lifts
  mutes it made itself, and tells you once when it loses a right it needs.

Everything is in the Mini App: send the bot `/settings`. Commands work too,
and `/help` lists them.

## Run your own

You need [Bun](https://bun.sh), and a bot from @BotFather with Serverless
turned on in its settings.

```sh
bun install
bunx tgcloud login   # asks for the bot's CLI token, from @BotFather
bun run deploy
```

Then send your bot `/claim`. That makes you its owner: you can keep it to
yourself, write to everyone who uses it, or hand it to someone else.

### As a webhook server

The same bot also runs on a server of your own, with SQLite. This is here only
until Telegram Serverless is out of beta. Chat photos are not shown in this
mode.

```sh
cp .env.sample .env   # then fill it in
bun run server
```

Telegram has to reach the server over https. To go back to Serverless, run
`bunx tgcloud webhook sync`.

## Work on it

Start with [AGENTS.md](AGENTS.md).

## Origins

This was my first project, started in June 2020, and where my coding journey
began. The original version is preserved as
[v1.0.0 (Legacy)](https://github.com/viperadnan-git/force-subscribe-telegram-bot/tree/v1.0.0).
Thanks to Hasibul Kabir and Spechide, who helped with it.

## Licence

[GPL-3.0](LICENSE)
