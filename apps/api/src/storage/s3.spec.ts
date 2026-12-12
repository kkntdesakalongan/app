import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPresignedDownload, createPresignedUpload, deleteObject, getObjectBytes, listObjects, putObject } from './s3'

const key = 'a//space +!%/雪.txt'
const objectUrl = 'https://storage.test:8443/s3/bucket/a//space%20%2B%21%25/%E9%9B%AA.txt'
const credential = 'example/20260101/us-east-1/s3/aws4_request'

beforeEach(() => {
  vi.stubEnv('S3_ENDPOINT', 'https://storage.test:8443/s3')
  vi.stubEnv('S3_BUCKET', 'bucket')
  vi.stubEnv('S3_ACCESS_KEY', 'example')
  vi.stubEnv('S3_SECRET_KEY', 'secret')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('presigns encoded paths and binds the upload content type', async () => {
  const download = await createPresignedDownload(key)
  const upload = await createPresignedUpload({ key, contentType: 'text/plain' })
  for (const signing of [download, upload]) {
    const [url] = signing.url.split('?')
    expect(url).toBe(objectUrl)
    expect(signing.expiresIn).toBe(900)
    expect(Object.fromEntries(new URL(signing.url).searchParams)).toMatchObject({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': credential,
      'X-Amz-Date': '20260101T000000Z',
      'X-Amz-Expires': '900',
    })
  }
  expect(new URL(download.url).searchParams.get('X-Amz-SignedHeaders')).toBe('host')
  expect(new URL(download.url).searchParams.get('X-Amz-Signature')).toBe('e90ec4a9133b03ebb73266f14aa0ecc3621e873340d8d409cb6b2f80cbe7e509')
  expect(new URL(upload.url).searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host')
  expect(new URL(upload.url).searchParams.get('X-Amz-Signature')).toBe('91a31fc741ccb87af0f9db15bd949612a4a1a579cea8fb94352641f7a6600035')
})

it('signs direct requests with the SHA-256 digest of the transmitted bytes', async () => {
  const fetchS3 = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 200 }))
    .mockResolvedValueOnce(new Response('abc'))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchS3)
  await putObject(key, Buffer.from('xabcx').subarray(1, 4), 'text/plain')
  expect(await getObjectBytes(key)).toEqual(new Uint8Array([97, 98, 99]))
  await deleteObject(key)
  const empty = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const expected = [
    ['PUT', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', '7ae2f0d5a9689e60c13786f9b5b93edddeded2004ebbd7ab98da42eef112c26b'],
    ['GET', empty, '5433ca556f5a204a572e857a85b9b9fba0c13d177d0dc2c93bde00dfed8ce9b9'],
    ['DELETE', empty, '1971504fc3abc3f1f9120ea649cb43f947dee605936bd60b0aacf5de4e729ba2'],
  ]
  expect(fetchS3.mock.calls).toHaveLength(expected.length)
  for (const [[url, init], [method, payload, signature]] of fetchS3.mock.calls.map((call, index) => [call, expected[index]!] as const)) {
    const sent = new Request(url, init)
    expect(sent.url).toBe(objectUrl)
    expect(sent.method).toBe(method)
    expect(sent.headers.get('x-amz-content-sha256')).toBe(payload)
    if (method === 'PUT') expect(await sent.text()).toBe('abc')
    const signedHeaders = (method === 'PUT' ? 'content-type;' : '') + 'host;x-amz-content-sha256;x-amz-date'
    expect(sent.headers.get('authorization')).toBe(`AWS4-HMAC-SHA256 Credential=${credential}, SignedHeaders=${signedHeaders}, Signature=${signature}`)
  }
})

it('reads object metadata and unescapes object keys and common prefixes once', async () => {
  vi.stubGlobal('fetch', async () => new Response(`
    <?xml version="1.0" encoding="UTF-8"?>
    <ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
      <Name>bucket</Name><Prefix>photos/</Prefix><KeyCount>3</KeyCount><IsTruncated>true</IsTruncated>
      <NextContinuationToken>one&amp;two</NextContinuationToken>
      <CommonPrefixes><Prefix>photos/folder &amp; friends/</Prefix></CommonPrefixes>
      <Contents><Key>photos/&lt;file&#x20;one&gt; &amp;amp;.txt</Key><Size>12</Size>
        <LastModified>2026-01-01T00:00:00.000Z</LastModified><ETag>&quot;sample&quot;</ETag></Contents>
      <Contents><Key>photos/&#38634;&apos;s.txt</Key><Size>0</Size></Contents>
    </ListBucketResult>
  `, { headers: { 'x-amz-request-id': 'test-id' } }))
  expect(await listObjects('photos/')).toMatchObject({
    Contents: [
      { Key: 'photos/<file one> &amp;.txt', Size: 12, ETag: '"sample"', LastModified: new Date('2026-01-01T00:00:00.000Z') },
      { Key: "photos/雪's.txt", Size: 0 },
    ],
    CommonPrefixes: [{ Prefix: 'photos/folder & friends/' }],
    KeyCount: 3,
    IsTruncated: true,
    NextContinuationToken: 'one&two',
    $metadata: { httpStatusCode: 200, requestId: 'test-id' },
  })
})
