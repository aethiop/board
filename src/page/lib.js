// The libraries of the page, under the names it calls them by. Where they come from stands in index.html.
import { h, render, Fragment } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import htm from 'htm'
import qrcode from 'qrcode-generator'

const html = htm.bind(h)

export { h, render, Fragment, html, qrcode, useEffect, useLayoutEffect, useMemo, useRef, useState }
