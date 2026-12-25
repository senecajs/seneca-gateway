# Changes

## 2.0.0 2026-11-20

First entry of this change log. Earlier versions are on npm and in the git history.

* Seneca 4: the peer dependency is `seneca` `^4.0.0` (was
  `>=3||>=4.0.0-rc2`). Seneca 3 users stay on `@seneca/gateway@1`.
* Node.js 24 or later (`engines.node` `>=24`, was `>=14`).
* The peer dependency `seneca-promisify` is removed. Seneca 4 has
  promises built in, and the tests no longer load the plugin (D4).
* The option defaults are built with the validator that Seneca passes to
  the plugin: `defaults` is now a function of `{ valid }` (B1). The
  plugin no longer requires `seneca` itself, so a second copy of Seneca
  can no longer build the defaults. The option values are unchanged.
* Seneca 4 closes plain-object option defaults. `custom`, `fixed` and
  `allow` stay open, but an unknown key in `timeout`, `error` or `debug`
  now stops the plugin with `invalid_plugin_option` (B13).
* TypeScript: the types are built against the Seneca 4 declarations.
  The plugin function is typed `this: Seneca.Instance` (B10).
* A `*` in an allowed parameter pattern matches a message value that is
  an object or an array, as with Seneca 3. Seneca 4's router matches a
  pattern only to a string, a number or a boolean, so with
  `allow: { 'role:entity,cmd:save': ['ent:*'] }` every save was refused
  as `not-allowed`, as `ent` is an object. Such a value now counts as
  present: a `*` parameter matches it, and an exact value or a glob does
  not.
* An allowed parameter pattern whose own value is a list, such as
  `ids:[1,2]`, makes the plugin fail to load, which stops Seneca. With
  Seneca 3 it matched the text `1,2`.
* An allowed parameter pattern with a value of `null` or `undefined`, such as
  `zone:null` or `{ zone: null }`, makes the plugin fail to load, which
  stops Seneca. Seneca 3 ignored that parameter, so leave it out to allow
  the same messages.
* Tests run on the Node.js test runner (`node:test`) with
  `node:assert/strict` instead of jest 29. The tests stay in
  TypeScript: `npm test` compiles them with `src/` into `dist-test/`
  (`tsc -p test`, ignored by git) and runs them. The 10 tests are the
  same. `toEqual` is `equal` or `deepEqual`, and `toMatchObject` is
  `partialDeepStrictEqual`. `npm test` prints a coverage report of
  `src/`, as jest did, with no threshold. jest, `@types/jest`, esbuild,
  esbuild-jest, `jest.config.js` and the `test-watch` script are
  removed. The repository has an `.nvmrc` that selects Node.js 24.
* The values of the `allow` option keep their type, as pattern values do on
  Seneca 4. An allowed parameter `x:1` allows a message with the number
  `1`, and refuses one with the string `'1'` as `not-allowed`, which
  Seneca 3 allowed. Write `x:"1"` to allow the string. A glob matches only
  strings.
* A value of a message body matches a pattern with the same type only:
  `{"id": 7}` runs the action for `id:7`, and `{"id": "7"}` that for
  `id:"7"`.
