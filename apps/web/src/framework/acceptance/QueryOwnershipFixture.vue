<script setup lang="ts">
import { computed, ref } from 'vue'
import { defineForm, defineResource, defineTable, Form, ListView, Table } from '@southneuhof/loom'
import { z } from 'zod/v4'

type Row = {
  id: string
  name: string
  owner: string
  rel_owner_name: string
}

const rows: Row[] = [
  { id: '1', name: 'Pertama', owner: '', rel_owner_name: 'Budi' },
  { id: '2', name: 'Kedua', owner: '', rel_owner_name: 'Sari' },
]

const rowSchema = z.object({ id: z.string(), name: z.string(), owner: z.string(), rel_owner_name: z.string() })
const table = defineTable({
  schema: rowSchema,
  labels: { name: 'Nama', owner: 'Pemilik' },
  columns: {
    name: { sortable: true },
    owner: { read: (record: Row) => record.rel_owner_name },
  },
})

const alpha = defineResource({
  key: 'alpha',
  identity: (record: Row) => record.id,
  list: { permission: null, ...table, load: async () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } }) },
})

const beta = defineResource({
  key: 'beta',
  identity: (record: Row) => record.id,
  list: { permission: null, ...table, load: async () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } }) },
})

const offline = defineResource({
  key: 'offline',
  identity: (record: Row) => record.id,
  list: { permission: null, ...table, load: () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } }) },
})

const localQuery = ref<Record<string, unknown>>({ page: 1, pageSize: 10 })
const localFooter = computed(() => [{ key: 'page', cells: { name: { text: 'Halaman' }, owner: { text: Number(localQuery.value.page) } } }])
const localLoad = () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } })

const draftSchema = z.object({ kind: z.string().optional(), reason: z.string().optional() })
const draftForm = defineForm({
  schema: draftSchema,
  fields: {
    kind: { label: 'Jenis', renderer: 'text' },
    reason: ({ draft }) => ({ label: 'Alasan', renderer: 'text', visible: draft.kind === 'lain' }),
  },
  submit: (draft) => draft,
})
const submitted = ref<z.output<typeof draftSchema>>()
</script>

<template>
  <div>
    <section id="fixture-two-resources">
      <ListView :resource="alpha" />
      <ListView :resource="beta" />
    </section>

    <section id="fixture-duplicate-resource">
      <ListView :resource="alpha" />
      <ListView :resource="alpha" namespace="archived" />
    </section>

    <section id="fixture-offline">
      <ListView :resource="offline" />
    </section>

    <section id="fixture-local-query">
      <Table v-bind="table" :load="localLoad" :query="localQuery" :footer-rows="localFooter" @update:query="localQuery = $event" />
    </section>

    <section id="fixture-draft">
      <Form v-bind="draftForm" :initial-data="{ kind: 'biasa' }" @submitted="submitted = $event.result" />
    </section>
  </div>
</template>
