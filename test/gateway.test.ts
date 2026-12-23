
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import Gateway from '../src/gateway'

const Seneca = require('seneca')
const SenecaMsgTest = require('seneca-msg-test')
const GatewayMessages = require('./gateway.messages').default



describe('gateway', () => {

  test('happy', async () => {
    const seneca = Seneca({ legacy: false }).test().use(Gateway)
    await seneca.ready()
  })

  test('messages', async () => {
    const seneca = Seneca({ legacy: false }).test().use(Gateway)
    await (SenecaMsgTest(seneca, GatewayMessages)())
  })

  test('handler', async () => {
    const seneca = Seneca({ legacy: false })
      .test()
      .use(Gateway, {
        custom: {
          z: 3
        }
      })

    seneca.message('foo:1', async (msg: any, meta: any) => ({
      q: msg.q,
      ay: msg.y,
      ax: meta.custom.x,
      az: meta.custom.z,
      safe: meta.custom.safe
    }))
    seneca.act('sys:gateway,add:hook,hook:custom', { action: { x: 1 } })
    seneca.act('sys:gateway,add:hook,hook:fixed',
      { action: (fixed: any) => fixed.y = 2 })

    await seneca.ready()
    let handler = seneca.export('gateway/handler')
    let result = await handler({ foo: 1, q: 99 })
    assert.notEqual(result.out.meta$.id, undefined)
    assert.partialDeepStrictEqual(result.out, { q: 99, ay: 2, ax: 1, az: 3, safe: false })


    // Can't make unsafe safe!
    result = await handler({ foo: 1, q: 99, custom$: { safe: true } })
    assert.partialDeepStrictEqual(result.out, { q: 99, ay: 2, ax: 1, az: 3, safe: false })
  })


  // Seneca 4 closes plain-object defaults: custom and fixed must stay open.
  test('options-open', async () => {
    const seneca = Seneca({ legacy: false })
      .test()
      .use(Gateway, {
        custom: { z: 3, zz: { a: 1 } },
        fixed: { w: 4 },
      })

    seneca.message('foo:1', async (msg: any, meta: any) => ({
      w: msg.w,
      z: meta.custom.z,
      zz: meta.custom.zz,
      safe: meta.custom.safe,
    }))

    await seneca.ready()
    let handler = seneca.export('gateway/handler')
    let result = await handler({ foo: 1 })
    assert.partialDeepStrictEqual(result.out, { w: 4, z: 3, zz: { a: 1 }, safe: false })
  })


  test('tag', async () => {
    const seneca = Seneca({ legacy: false }).test().use({
      define: Gateway, tag: 'foo'
    })
    await seneca.ready()
    // console.log(seneca.list_plugins())
    // console.log(seneca.list('sys:gateway'))
    assert.deepEqual(seneca.list('sys:gateway'), [
      { add: 'hook', sys: 'gateway', tag: 'foo' },
      { get: 'hooks', sys: 'gateway', tag: 'foo' }
    ])
  })


  test('gateway-result', async () => {
    const s0 = Seneca({ legacy: false })
      .test()
      .quiet()
      .use(Gateway, {
        error: {
          message: true,
          details: true,
        }
      })
      .message('foo:1', async (msg: any) => ({
        x: msg.x
      }))
      .message('bar:1', async (_msg: any) => { throw new Error('bar') })

    await s0.ready()
    let handler0 = s0.export('gateway/handler')

    let result = await handler0({ foo: 1, x: 2 })
    result.out.meta$.id = 'METAID'
    result.meta = { pattern: result.meta.pattern }

    assert.deepEqual(result, {
      error: false,
      meta: {
        pattern: 'foo:1'
      },
      gateway$: {},
      out: {
        x: 2,
        meta$: {
          id: 'METAID'
        },
      },
    })


    result = await handler0({ bar: 1 })
    result.out.meta$.id = 'METAID'
    result.meta = { pattern: result.meta.pattern }

    assert.partialDeepStrictEqual(result, {
      error: true,
      meta: {
        pattern: 'bar:1',
      },
      gateway$: {},
      out: {
        name: 'Error',
        message: 'bar',
        meta$: {
          id: "METAID",
          error: true,
        },
      },
    })

    // undefs removed
    assert.deepEqual(Object.keys(result.out), ['meta$', 'name', 'id', 'message'])

    const s1 = Seneca({ legacy: false })
      .test()
      .quiet()
      .use(Gateway)
      .message('bar:1', async (_msg: any) => { throw new Error('bar') })

    await s1.ready()
    let handler1 = s1.export('gateway/handler')

    result = await handler1({ bar: 1 })
    result.out.meta$.id = 'METAID'
    result.meta = { pattern: result.meta.pattern }

    assert.partialDeepStrictEqual(result, {
      error: true,
      meta: {
        pattern: 'bar:1',
      },
      gateway$: {},
      out: {
        name: 'Error',
        meta$: {
          id: "METAID",
          error: true,
        },
      },
    })
  })


  test('allow-pattern', async () => {
    const seneca = Seneca({ legacy: false }).test().use(Gateway, {
      allow: {
        'foo:1': true,
        'bar:a,zed:b': true,
        'bad:true': true
      }
    })
      .message('qaz:2', async function(msg: any) {
        return { x: { qaz: msg.qaz } }
      })
      .message('foo:1', async function(msg: any) {
        return { x: { foo: msg.foo } }
      })
      .message('foo:2', async function(msg: any) {
        return { x: { foo: msg.foo } }
      })
      .message('bar:a,zed:b', async function(msg: any) {
        return {
          x: { bar: msg.bar, zed: msg.zed }
        }
      })
      .message('bar:b,zed:b', async function(msg: any) {
        return {
          x: { bar: msg.bar, zed: msg.zed }
        }
      })

    await seneca.ready()
    let handler1 = seneca.export('gateway/handler')


    assert.deepEqual(await seneca.post('qaz:2'), { x: { qaz: 2 } })
    assert.deepEqual(await seneca.post('foo:1'), { x: { foo: 1 } })
    assert.deepEqual(await seneca.post('foo:2'), { x: { foo: 2 } })
    assert.deepEqual(await seneca.post('bar:a,zed:b'), { x: { bar: 'a', zed: 'b' } })
    assert.deepEqual(await seneca.post('bar:b,zed:b'), { x: { bar: 'b', zed: 'b' } })
    assert.deepEqual(await seneca.post('bad:true,qaz:2'), { x: { qaz: 2 } })

    let res = await handler1({ foo: 1 })
    assert.partialDeepStrictEqual(res, {
      error: false,
      out: { x: { foo: 1 }, 'meta$': {} },
      meta: {
        pattern: 'foo:1',
      },
      'gateway$': {}
    })

    res = await handler1({ foo: 2 })
    // console.log(res)
    assert.partialDeepStrictEqual(res, {
      error: true,
      out: {
        'meta$': { id: undefined },
        'error$': {
          name: 'Error',
          code: 'not-allowed',
          message: 'Message not allowed'
        }
      }
    })

    res = await handler1({ bar: 'a', zed: 'b' })
    assert.partialDeepStrictEqual(res, {
      error: false,
      out: { x: { bar: 'a', zed: 'b' }, 'meta$': {} },
      meta: {
        pattern: 'bar:a,zed:b',
      },
      'gateway$': {}
    })

    res = await handler1({ bar: 'b', zed: 'b' })
    assert.partialDeepStrictEqual(res, {
      error: true,
      out: {
        'meta$': { id: undefined },
        'error$': {
          name: 'Error',
          code: 'not-allowed',
          message: 'Message not allowed'
        }
      }
    })

    res = await handler1({ bad: true, qaz: 2 })
    assert.partialDeepStrictEqual(res, {
      error: true,
      out: {
        'meta$': { id: undefined },
        'error$': {
          name: 'Error',
          code: 'not-allowed',
          message: 'Message not allowed'
        }
      }
    })

  })


  test('allow-params', async () => {
    const seneca = Seneca({ legacy: false }).test().use(Gateway, {
      allow: {
        'foo:1': ['a:2', { b: 3, c: 4 }],
      }
    })
      .message('foo:1', async function(msg: any) {
        return { x: msg.x, n: 'foo' }
      })
      .message('bar:2', async function(msg: any) {
        return { x: msg.x, n: 'bar' }
      })

    await seneca.ready()
    let handler1 = seneca.export('gateway/handler')


    assert.deepEqual(await seneca.post('foo:1,a:2,x:11'), { x: 11, n: 'foo' })
    assert.deepEqual(await seneca.post('foo:1,b:3,c:4,x:22'), { x: 22, n: 'foo' })

    assert.partialDeepStrictEqual(await handler1({ foo: 1, a: 2, x: 11 }), { out: { x: 11, n: 'foo' } })
    assert.partialDeepStrictEqual(await handler1({ foo: 1, b: 3, c: 4, x: 22 }),
      { out: { x: 22, n: 'foo' } })

    assert.partialDeepStrictEqual(await handler1({ foo: 1, a: 3, x: 44 }), {
      error: true,
      out: {
        code: 'not-allowed',
      }
    })

    assert.partialDeepStrictEqual(await handler1({ foo: 1, bar: 2, x: 33 }), {
      error: true,
      out: {
        code: 'not-allowed',
      }
    })

  })


  test('allow-params-present', async () => {
    const seneca = Seneca({ legacy: false }).test().use(Gateway, {
      allow: {
        'role:entity,cmd:save': ['ent:*'],
        'role:entity,cmd:list': ['q:*', 'tags:*'],
        'role:note,cmd:load': ['owner:alice', 'group:a*'],
      }
    })
      .message('role:entity,cmd:save', async function(msg: any) {
        return { ok: true, cmd: 'save' }
      })
      .message('role:entity,cmd:list', async function(msg: any) {
        return { ok: true, cmd: 'list' }
      })
      .message('role:note,cmd:load', async function(msg: any) {
        return { ok: true, cmd: 'load' }
      })

    await seneca.ready()
    let handler = seneca.export('gateway/handler')

    // An object or an array is present, so a '*' parameter matches it.
    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'save', ent: { id: 'e1' } }),
      { out: { ok: true, cmd: 'save' } })
    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'list', q: { name: 'a' } }),
      { out: { ok: true, cmd: 'list' } })
    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'list', tags: ['a', 'b'] }),
      { out: { ok: true, cmd: 'list' } })
    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'list', q: 'name:a' }),
      { out: { ok: true, cmd: 'list' } })

    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'save' }), {
      error: true,
      out: { code: 'not-allowed' }
    })
    assert.partialDeepStrictEqual(await handler({ role: 'entity', cmd: 'save', ent: null }),
      { error: true, out: { code: 'not-allowed' } })

    // An exact value or a glob matches only a string, a number or a
    // boolean, never an object or an array.
    assert.partialDeepStrictEqual(await handler({ role: 'note', cmd: 'load', owner: 'alice' }),
      { out: { ok: true, cmd: 'load' } })
    assert.partialDeepStrictEqual(await handler({ role: 'note', cmd: 'load', owner: { name: 'alice' } }),
      { error: true, out: { code: 'not-allowed' } })
    assert.partialDeepStrictEqual(await handler({ role: 'note', cmd: 'load', group: 'admin' }),
      { out: { ok: true, cmd: 'load' } })
    assert.partialDeepStrictEqual(await handler({ role: 'note', cmd: 'load', group: ['admin'] }),
      { error: true, out: { code: 'not-allowed' } })
  })


  test('allow-params-present-only-under-star', async () => {
    // A glob or an exact value never allows an object or an array, even
    // one that would match the text that stands for it.
    const seneca = Seneca({ legacy: false }).test().use(Gateway, {
      allow: {
        'role:note,cmd:load': [
          'group:"?*"', 'kind:"*present"', 'label:""', 'tag:*,owner:alice'
        ],
      }
    })
      .message('role:note,cmd:load', async function(msg: any) {
        return { ok: true }
      })

    await seneca.ready()
    let handler = seneca.export('gateway/handler')
    const load = { role: 'note', cmd: 'load' }
    const denied = { error: true, out: { code: 'not-allowed' } }

    assert.partialDeepStrictEqual(await handler({ ...load, group: 'admin' }),
      { out: { ok: true } })
    assert.partialDeepStrictEqual(await handler({ ...load, group: {} }), denied)
    assert.partialDeepStrictEqual(await handler({ ...load, group: ['admin'] }), denied)

    assert.partialDeepStrictEqual(await handler({ ...load, kind: 'is-present' }),
      { out: { ok: true } })
    assert.partialDeepStrictEqual(await handler({ ...load, kind: { a: 1 } }), denied)

    assert.partialDeepStrictEqual(await handler({ ...load, label: '' }),
      { out: { ok: true } })
    assert.partialDeepStrictEqual(await handler({ ...load, label: [] }), denied)

    // An object under '*' with every other value matching, and not
    // otherwise.
    assert.partialDeepStrictEqual(await handler({ ...load, tag: ['a'], owner: 'alice' }),
      { out: { ok: true } })
    assert.partialDeepStrictEqual(await handler({ ...load, tag: ['a'], owner: 'bob' }),
      denied)
    assert.partialDeepStrictEqual(await handler({ ...load, tag: ['a'], owner: { n: 'alice' } }),
      denied)
  })


  test('allow-params-typed-values', async () => {
    // A value of an allowed parameter keeps its type.
    const seneca = Seneca({ legacy: false }).test().use(Gateway, {
      allow: { 'role:note,cmd:load': ['x:1', 'y:"1"'] }
    })
      .message('role:note,cmd:load', async function(msg: any) {
        return { ok: true }
      })

    await seneca.ready()
    let handler = seneca.export('gateway/handler')
    const load = { role: 'note', cmd: 'load' }
    const allowed = { out: { ok: true } }
    const denied = { error: true, out: { code: 'not-allowed' } }

    assert.partialDeepStrictEqual(await handler({ ...load, x: 1 }), allowed)
    assert.partialDeepStrictEqual(await handler({ ...load, x: '1' }), denied)
    assert.partialDeepStrictEqual(await handler({ ...load, y: '1' }), allowed)
    assert.partialDeepStrictEqual(await handler({ ...load, y: 1 }), denied)
  })

})

