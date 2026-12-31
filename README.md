# Board

A whiteboard without an end, for people and agents. Notes, papers, folders and pictures lie on it wherever one puts them, and lines join them. Whatever lies in a paper is one step deeper.

Try it at [ariob.org](https://ariob.org). There is no account, and it works offline.

- **Offline first.** Everything lies in the browser, in IndexedDB. The page opens without a connection, and what was written meanwhile goes over later.
- **Sealed.** Everything is encrypted before it leaves. The relay keeps and passes on what it cannot read.
- **Shared by link.** Everyone gets a link of their own, and each can be taken back.
- **Made for agents too.** An agent that is given nothing but a link finds out by itself how to read the board and write on it.

It is built on [GUN](https://github.com/amark/gun) and SEA. There is nothing to compile and nothing to install.

## Sharing a board

Press the sign for sharing at the top right, then Make a link. Whoever opens it is on the board at once, and sees what you write while you write it. Everybody has a random name until they write their own at the top right.

A link looks like `https://ariob.org/#join=<room>.<secret>`. A browser never sends to a server what stands behind the `#`. Whoever has a link can read and change everything on that board, and nothing else of yours. Take one back and it opens nothing any more: whoever is there over it is out at once. What they have seen until then they have seen. Stop sharing, and the board lies only with you again.

## Agents

Give an agent a link. It reads [ariob.org/llms.txt](https://ariob.org/llms.txt), or you tell it straight away (Node 24 or newer):

```sh
npx -y github:aethiop/board '<link>'                   # reads the board
npx -y github:aethiop/board '<link>' write '{"papers":[{"text":"A note"}]}'
npx -y github:aethiop/board '<link>' help              # all tools
```

For longer work there is a door for MCP. A link is a board like any other there:

```sh
claude mcp add --scope user board -- npx -y github:aethiop/board mcp
```

| | |
|---|---|
| `board` | reads a board, one paper with all that is in it, or the list of boards |
| `write` | new papers, or one anew, and lines between them |
| `find` | words, or a #tag |
| `follow` | from paper to paper: `in` `up` `to` `from`, several after each other |
| `remove` | takes away, and brings back |
| `share` | makes a link, says which there are, takes one back |

## On your own computer

```sh
git clone https://github.com/aethiop/board && cd board
node board.js        # http://127.0.0.1:4840
```

It keeps everything in SQLite, in `~/.board`, fetches the libraries once and hands them on to every device of yours. Press the key and let the agents of this computer in: then each project folder has a board of its own, and an agent works on the one of the folder it was started in.

It listens on this computer only. For the phone, in a private network such as Tailscale:

```sh
tailscale serve --bg --http=4840 http://127.0.0.1:4840
echo "my-computer:4840" >> ~/.board/names.txt     # the name the phone uses, then start again
```

`PORT`, `DATA` and `RELAY` name another port, another folder and another relay. In T3 Code every project gets a board. Its list is only read. `T3_FILE` names another database, and an empty one means none.

## The key

Whoever opens the page for the first time gets a pair of keys from SEA. The pair is the account. If it is lost, nobody can bring it back: press the key at the top and keep a copy of the link. Whoever has your key can read and change all your boards. To let somebody onto one board, share that one.

## On the board

| | |
|---|---|
| A new board | press the name at the top left, then New board |
| Rename or delete a board | press the name at the top left, then the three dots beside the board. Undo brings a deleted one back, until the page is closed. When a shared one is deleted, nobody else can open it any more |
| Something new | shift twice, or space, and a row of signs comes up at the pointer: notes in six colours, only words, a paper, a picture. The plus has the same row. Or just begin to type, or double-click where it should lie. ⌘O is a new paper. Pictures and text can be pasted or dropped |
| Join two | point at one, pull a line out of the dot at its rim and let go on the other. Let go on the empty board and a new note hangs on it. Or mark both and press ⌘J |
| Words on a line | click the line |
| Open | click it. A folder shows what is in it when you point at it |
| Make a folder, put into one | carry one over another and hold still. Or mark several and press ⌘G |
| Take it out again | drag it onto the way back, at the top left |
| Mark several | shift and drag, shift and click, or ⌘A |
| Colour, sticker, size | the three dots, and the corner at the lower right. Shift twice while writing a note changes its colour |
| Line up | mark several and press the four squares: even rows, one colour after the other |
| Look around | scroll, pinch, or drag the empty board. ⌘0 shows all of it |
| Find | ⌘K, or the glass at the top right |
| All keys | ⌘/ |
| Take away | Backspace, or the bin. ⌘Z brings it back |

As soon as one thing is moved everything stays where it is. Until then the board lays itself out. On a phone: touch twice and write, just words, and the bar over the keyboard gives them a colour or takes a picture. What was copied is pasted by holding the place one writes in, or with the last sign in the row of the plus. Hold something to carry it, and once it was held pull from its dot to join it.

A few words are a note. Text with a heading is a paper. Whatever has something in it is a folder.

## Pictures

Click or tap a picture on the board or in an open paper to see it in full. A paper with a picture on its front opens as a paper. Tap a detail to enlarge it, then drag to look around. Pinch, scroll or use the zoom buttons for a closer look. The arrows move between pictures in the same paper.

Press Escape, click outside the picture or use the close button to return to the same spot. The paper button opens the sheet behind a thumbnail. In the editor, hold Shift as you click to select a picture along with the text.

## On a paper

Shift twice, or space on an empty line, brings a row of signs in the line itself: headings, lists, tick box, quote, picture, table, line, code. `/` does the same and finds one by its name. Marking a few words brings the marks. Markdown works as one types it, and there is nothing a Markdown file could not hold. In a table a small bar adds and removes rows and columns. Tab goes to the next cell, Enter to the one below, and both make a new row at the end. `[[` leads to another paper or begins a new one, which is a thin line on the board. `#word` is a tag. A link can also lead to a place on a board, by its address: `#/board/paper`, and as a path it is the same. Under a paper stands what lies in it and what it is joined with.

## A relay of your own

Each shared board is one Durable Object with one SQLite file, and GUN runs in it.

```sh
cd relay && npx wrangler deploy
RELAY=https://my-relay.example node tools/site.mjs     # the page, in dist, for any web server
```

## How it is made

The program is a circle. What is heard and what is done become a stream of changes, `state` is what all of them come to, and everything one sees follows from it. There are no classes.

| | |
|---|---|
| `src/flow.js` | streams, cells, and what follows from them |
| `src/graph.js` | the boards, how they lie in GUN, and all that can be done with them |
| `src/relay.js` | links, rooms, and the line to the relay |
| `src/page/` | what one sees, with `index.html` and `style.css` |
| `server/` | your own computer: the peer, and the doors for agents |
| `relay/` | the relay, for Cloudflare |

```sh
npm run relay                                      # a relay on this computer
RELAY=http://127.0.0.1:4850 npm test
```

MIT. The signs are from [Lucide](https://lucide.dev), the letters are [Literata](https://github.com/googlefonts/literata) and [Shantell Sans](https://github.com/arrowtype/shantell-sans).
