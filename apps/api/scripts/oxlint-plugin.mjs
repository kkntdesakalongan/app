const routeFactoryNames = new Set(['defineRoute', 'list', 'detail', 'create', 'update', 'deleteRoute'])
const permissionGuardNames = new Set(['requirePermission'])
const isSprindle = (source) => source === '@southneuhof/sprindle'

function normalizedFilename(filename) {
  return String(filename).replaceAll('\\', '/')
}

function isRouteFile(filename) {
  const path = normalizedFilename(filename)
  return path.startsWith('src/routes/') || path.includes('/src/routes/')
}

const publicRoutes = [
  'disaster-reports/create',
  'gis-data',
  'gis-data/[code]',
  'gis-data/[code]/tiles',
  'map-pins',
  'report-categories',
]

function isPublicRouteFile(filename) {
  const path = normalizedFilename(filename)
  return publicRoutes.some((route) => path.endsWith(`/routes/public/${route}/+server.ts`)) || /\/routes\/(?:health|openapi\.json|api\/auth\/.+)\/\+server\.ts$/.test(path)
}

function propertyName(node) {
  if (!node || node.computed) return undefined
  if (node.key.type === 'Identifier') return node.key.name
  if (node.key.type === 'Literal' && typeof node.key.value === 'string') return node.key.value
  return undefined
}

function calledName(node) {
  return node?.type === 'CallExpression' && node.callee.type === 'Identifier' ? node.callee.name : undefined
}

function importedName(node) {
  if (node.type === 'Identifier') return node.name
  return typeof node.value === 'string' ? node.value : undefined
}

function collectImportedNames(node, sourceMatches, importedNames, target) {
  if (!sourceMatches(node.source.value)) return
  for (const specifier of node.specifiers) {
    if (specifier.type !== 'ImportSpecifier') continue
    const imported = importedName(specifier.imported)
    if (imported && importedNames.has(imported)) target.add(specifier.local.name)
  }
}

function collectScopedNames(node, scopeNames, factoryNames, target) {
  if (node.id.type !== 'ObjectPattern' || !isCallTo(node.init, scopeNames)) return
  for (const property of node.id.properties) {
    if (property.type === 'Property' && factoryNames.has(propertyName(property)) && property.value.type === 'Identifier') {
      target.add(property.value.name)
    }
  }
}

function firstObjectArgument(node) {
  const first = node.arguments[0]
  return first?.type === 'ObjectExpression' ? first : undefined
}

function findProperty(object, name) {
  return object?.properties.find((property) => property.type === 'Property' && propertyName(property) === name)
}

function isCallTo(node, names) {
  const name = calledName(node)
  return name !== undefined && names.has(name)
}

function isInsideListOption(node, optionName, listNames) {
  let current = node.parent
  while (current) {
    if (current.type === 'Property' && propertyName(current) === optionName) {
      const object = current.parent
      const call = object?.type === 'ObjectExpression' ? object.parent : undefined
      if (object && call?.type === 'CallExpression' && call.arguments[0] === object && isCallTo(call, listNames)) return true
    }
    current = current.parent
  }
  return false
}

function isMemberCall(node, innerName, outerName) {
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression' || node.callee.computed) return false
  const outer = node.callee
  if (outer.property.type !== 'Identifier' || outer.property.name !== innerName) return false
  const inner = outer.object
  return inner.type === 'MemberExpression' && !inner.computed && inner.property.type === 'Identifier' && inner.property.name === outerName
}

export const routeAuthorization = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      missingAuthorize: 'Route factories must declare authorize.',
      redundantAuthenticated: 'Permission guards already authenticate; remove authenticated().',
    },
  },
  create(context) {
    const routeNames = new Set()
    const customNames = new Set()
    const scopeNames = new Set()
    const authenticatedNames = new Set()
    const permissionNames = new Set()

    return {
      ImportDeclaration(node) {
        collectImportedNames(node, isSprindle, routeFactoryNames, routeNames)
        collectImportedNames(node, isSprindle, new Set(['defineRoute']), customNames)
        collectImportedNames(node, isSprindle, new Set(['forScope']), scopeNames)
        collectImportedNames(node, isSprindle, new Set(['authenticated']), authenticatedNames)
        collectImportedNames(node, (source) => source.endsWith('/identity'), permissionGuardNames, permissionNames)
      },
      VariableDeclarator(node) {
        collectScopedNames(node, scopeNames, routeFactoryNames, routeNames)
        collectScopedNames(node, scopeNames, new Set(['defineRoute']), customNames)
      },
      CallExpression(node) {
        const path = normalizedFilename(context.getFilename())
        if (path.endsWith('.spec.ts') || isPublicRouteFile(path) || !isCallTo(node, routeNames)) return
        const options = firstObjectArgument(node)
        const authorize = findProperty(options, 'authorize')
        const permission = options?.properties.some((property) =>
          property.type === 'SpreadElement' && isCallTo(property.argument, permissionNames),
        )
        if (!authorize) {
          if (permission) return
          if (isCallTo(node, customNames) && path.includes('/routes/(authenticated)/')) return
          context.report({ node, messageId: 'missingAuthorize' })
          return
        }
        if (authorize.value.type !== 'ArrayExpression') return
        const authenticatedCall = authorize.value.elements.find((element) => isCallTo(element, authenticatedNames))
        if (authenticatedCall && permission) context.report({ node: authenticatedCall, messageId: 'redundantAuthenticated' })
      },
    }
  },
}

export const routePrimitives = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      requestJson: 'Declare the JSON schema in the route input.',
      imperativeDefaultSort: 'Declare the default sort in the scope read options.',
      listResponseJson: 'Use list({ enrich }) instead of parsing args.response.json() in a list after hook.',
    },
  },
  create(context) {
    const listNames = new Set()
    const scopeNames = new Set()

    return {
      ImportDeclaration(node) {
        collectImportedNames(node, isSprindle, new Set(['list']), listNames)
        collectImportedNames(node, isSprindle, new Set(['forScope']), scopeNames)
      },
      VariableDeclarator(node) {
        collectScopedNames(node, scopeNames, new Set(['list']), listNames)
      },
      CallExpression(node) {
        if (!isRouteFile(context.getFilename())) return
        if (isMemberCall(node, 'json', 'req')) context.report({ node, messageId: 'requestJson' })
        if (isMemberCall(node, 'json', 'response') && isInsideListOption(node, 'after', listNames)) context.report({ node, messageId: 'listResponseJson' })
      },
      AssignmentExpression(node) {
        if (!isRouteFile(context.getFilename()) || node.operator !== '??=') return
        const left = node.left
        if (left.type !== 'MemberExpression' || left.computed || left.object.type !== 'Identifier' || left.object.name !== 'query' || left.property.type !== 'Identifier' || left.property.name !== 'sort') return
        if (isInsideListOption(node, 'before', listNames)) context.report({ node, messageId: 'imperativeDefaultSort' })
      },
    }
  },
}

export default {
  meta: { name: 'carta' },
  rules: {
    'route-authorization': routeAuthorization,
    'route-primitives': routePrimitives,
  },
}
