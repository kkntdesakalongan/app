<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import { ListView, useResource } from '@southneuhof/loom'
import { Switch } from '@southneuhof/loom-m3-vue'
import { listRoleAssignments } from '@/framework/routeAccess'
import { errorMessage } from '@/utils/error-message'
import { roleAssignments as resource, type RoleAssignment } from './role-assignments.resource'

definePage({ meta: { permission: listRoleAssignments } })

const route = useRoute('settings-users-detail-role-assignments')
const userId = computed(() => String(route.params.userId))
const { commands } = useResource(resource)
const pending = ref(new Set<string>())

function canToggle(row: RoleAssignment) {
  return commands.set.withContext({ record: row }).can(userId.value, String(row.id), !row.assigned)
}

function isPending(roleId: string) {
  return pending.value.has(roleId)
}

async function toggle(row: RoleAssignment) {
  const roleId = String(row.id)
  const command = commands.set.withContext({ record: row })
  if (!command.can(userId.value, roleId, !row.assigned) || isPending(roleId)) return
  const assigned = !row.assigned
  pending.value = new Set(pending.value).add(roleId)
  try {
    await command.run(userId.value, roleId, assigned)
  } catch (error) {
    toast.error(errorMessage(error, 'Role assignment update failed.'))
  } finally {
    const remaining = new Set(pending.value)
    remaining.delete(roleId)
    pending.value = remaining
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <ListView title="Role Assignments" :resource="resource" :scope="{ userId }">
      <template #row-actions="{ record }">
        <Switch
          :model-value="record.assigned"
          v-bind="{ 'data-role': record.id, 'aria-label': `Role ${record.name}` }"
          :disabled="isPending(record.id) || !canToggle(record)"
          @update:model-value="toggle(record)"
        />
      </template>
    </ListView>
  </div>
</template>
