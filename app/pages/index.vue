<script setup lang="ts">
type TaskStatus = "todo" | "in_progress" | "on_hold" | "done";

interface Task {
  id: string;
  title: string;
  description: string | null;
  jiraKey: string | null;
  link: string | null;
  sprint: string;
  status: TaskStatus;
  position: number;
  createdAt: string;
  updatedAt: string;
}

interface TaskForm {
  title: string;
  description: string;
  jiraKey: string;
  link: string;
  sprint: string;
  status: TaskStatus;
}

const columns: { id: TaskStatus; name: string; dot: string; badge: string }[] =
  [
    {
      id: "todo",
      name: "Todo",
      dot: "bg-gray-400",
      badge: "bg-gray-200 text-gray-700",
    },
    {
      id: "in_progress",
      name: "Bezig",
      dot: "bg-primary-500",
      badge: "bg-primary-100 text-primary-700",
    },
    {
      id: "on_hold",
      name: "On hold",
      dot: "bg-amber-400",
      badge: "bg-amber-100 text-amber-800",
    },
    {
      id: "done",
      name: "Klaar",
      dot: "bg-emerald-500",
      badge: "bg-emerald-100 text-emerald-800",
    },
  ];

const sprints = new Set(
  Array.from(
    { length: 15 },
    (_, index) => `26-${String(index + 16).padStart(2, "0")}`,
  ),
);
const route = useRoute();
const router = useRouter();
const selectedSprint = computed(() => {
  const sprint = route.query.s;
  return typeof sprint === "string" && sprints.has(sprint) ? sprint : "26-16";
});

const { data: tasks, refresh } = await useAsyncData<Task[]>(
  "tasks",
  () =>
    $fetch("/api/tasks", {
      query: { s: selectedSprint.value },
    }),
  {
    default: () => [],
  },
);

const { data: allTasks, refresh: refreshAllTasks } = await useAsyncData<Task[]>(
  "all-tasks",
  () => $fetch("/api/tasks"),
  {
    default: () => [],
  },
);

const isModalOpen = ref(false);
const editingTask = ref<Task | null>(null);
const isSaving = ref(false);
const isRefreshing = ref(false);
const errorMessage = ref("");
const search = ref("");
const copiedTaskId = ref<string | null>(null);
const draggedTaskId = ref<string | null>(null);
const activeDropColumn = ref<TaskStatus | null>(null);
const form = reactive<TaskForm>({
  title: "",
  description: "",
  jiraKey: "",
  link: "",
  sprint: "26-16",
  status: "todo",
});
let refreshInterval: number | undefined;

const visibleTasks = computed(() => {
  const query = search.value.trim().toLowerCase();
  return tasks.value.filter(
    (task) =>
      !query ||
      [task.title, task.description, task.jiraKey, task.link].some((value) =>
        value?.toLowerCase().includes(query),
      ),
  );
});

const duplicateJiraKeys = computed(() => {
  const counts = new Map<string, number>();

  for (const task of allTasks.value) {
    const jiraKey = task.jiraKey?.trim().toLowerCase();
    if (jiraKey) counts.set(jiraKey, (counts.get(jiraKey) || 0) + 1);
  }

  return new Set(
    [...counts].filter(([, count]) => count > 1).map(([jiraKey]) => jiraKey),
  );
});

function hasDuplicateJiraKey(task: Task) {
  const jiraKey = task.jiraKey?.trim().toLowerCase();
  return Boolean(jiraKey && duplicateJiraKeys.value.has(jiraKey));
}

const existingJiraSprints = computed(() => {
  const jiraKey = form.jiraKey.trim().toLowerCase();
  if (!jiraKey) return [];

  return [
    ...new Set(
      allTasks.value
        .filter(
          (task) =>
            task.id !== editingTask.value?.id &&
            task.jiraKey?.trim().toLowerCase() === jiraKey,
        )
        .map((task) => task.sprint),
    ),
  ].sort();
});

const existingJiraWarning = computed(() => {
  if (!existingJiraSprints.value.length) return "";
  const sprintLabel =
    existingJiraSprints.value.length === 1 ? "sprint" : "sprints";
  return `Deze Jira-key bestaat al in ${sprintLabel} ${existingJiraSprints.value.join(", ")}.`;
});

async function refreshTasks() {
  if (isRefreshing.value) return;
  isRefreshing.value = true;
  try {
    await Promise.all([refresh(), refreshAllTasks()]);
  } finally {
    isRefreshing.value = false;
  }
}

onBeforeUnmount(() => {
  if (refreshInterval) window.clearInterval(refreshInterval);
});

async function selectSprint(sprint: string) {
  if (!sprints.has(sprint) || sprint === selectedSprint.value) return;
  try {
    await router.replace({ query: { ...route.query, s: sprint } });
  } catch {
    errorMessage.value = "Sprint wijzigen is niet gelukt.";
  }
}

watch(
  () => route.query.s,
  () => {
    void refreshTasks();
  },
);

function tasksForColumn(status: TaskStatus) {
  return visibleTasks.value.filter((task) => task.status === status);
}

function resetForm() {
  form.title = "";
  form.description = "";
  form.jiraKey = "";
  form.link = "";
  form.sprint = selectedSprint.value;
  form.status = "todo";
  errorMessage.value = "";
}

function createTask() {
  editingTask.value = null;
  resetForm();
  isModalOpen.value = true;
}

function editTask(task: Task) {
  editingTask.value = task;
  form.title = task.title;
  form.description = task.description || "";
  form.jiraKey = task.jiraKey || "";
  form.link = task.link || "";
  form.sprint = task.sprint;
  form.status = task.status;
  errorMessage.value = "";
  isModalOpen.value = true;
}

function fillJiraKeyFromLink() {
  const jiraKey = form.link.match(/\bEP-[A-Z0-9]+\b/i)?.[0];
  if (jiraKey) form.jiraKey = jiraKey.toUpperCase();
}

async function copyTaskLink(task: Task) {
  if (!task.link) return;
  try {
    await navigator.clipboard.writeText(task.link);
    copiedTaskId.value = task.id;
    window.setTimeout(() => {
      if (copiedTaskId.value === task.id) copiedTaskId.value = null;
    }, 2_000);
  } catch {
    errorMessage.value = "Link kopiëren is niet gelukt.";
  }
}

function closeModal() {
  if (isSaving.value) return;
  isModalOpen.value = false;
  editingTask.value = null;
  resetForm();
}

async function saveTask() {
  if (!form.title.trim()) {
    errorMessage.value = "Geef de taak een titel.";
    return;
  }

  isSaving.value = true;
  errorMessage.value = "";
  try {
    if (editingTask.value) {
      await $fetch(`/api/tasks/${editingTask.value.id}`, {
        method: "PATCH",
        body: { ...form },
      });
    } else {
      await $fetch("/api/tasks", { method: "POST", body: { ...form } });
    }
    await refreshTasks();
    isModalOpen.value = false;
    editingTask.value = null;
    resetForm();
  } catch (error: any) {
    errorMessage.value =
      error?.data?.statusMessage ||
      "Opslaan is niet gelukt. Probeer het opnieuw.";
  } finally {
    isSaving.value = false;
  }
}

async function moveTask(task: Task, status: TaskStatus) {
  if (task.status === status) return;
  try {
    await $fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      body: { status },
    });
    await refreshTasks();
  } catch {
    errorMessage.value = "Verplaatsen is niet gelukt.";
  }
}

async function deleteTask(task: Task) {
  if (!window.confirm(`Weet je zeker dat je “${task.title}” wilt verwijderen?`))
    return;
  try {
    await $fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    await refreshTasks();
  } catch {
    errorMessage.value = "Verwijderen is niet gelukt.";
  }
}

function startDrag(event: DragEvent, id: string) {
  draggedTaskId.value = id;
  event.dataTransfer?.setData("text/plain", id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
}

function endDrag() {
  draggedTaskId.value = null;
  activeDropColumn.value = null;
}

async function dropOnColumn(event: DragEvent, status: TaskStatus) {
  event.preventDefault();
  const id = draggedTaskId.value || event.dataTransfer?.getData("text/plain");
  endDrag();
  const task = tasks.value.find((item) => item.id === id);
  if (task) await moveTask(task, status);
}
</script>

<template>
  <main class="min-h-screen bg-gray-100 max-h-screen overflow-hidden">
    <div class="mx-auto max-w-[1680px] px-8 py-5">
      <header class="mb-3 grid grid-cols-2 gap-5">
        <div
          class="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-xs"
        >
          <p class="text-gray-500">
            <span class="font-semibold text-gray-800">{{
              visibleTasks.length
            }}</span>
            taken in sprint {{ selectedSprint }}
          </p>
        </div>

        <div class="flex w-full items-center justify-end gap-3">
          <label for="sprint-filter" class="relative block">
            <span
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400"
              >Sprint</span
            >
            <select
              id="sprint-filter"
              :value="selectedSprint"
              class="h-10 w-36 appearance-none rounded-lg border border-gray-200 bg-white py-0 pl-14 pr-8 text-sm font-semibold text-gray-700 outline-none focus:border-primary-400 focus:ring-3 focus:ring-primary-100"
              @change="selectSprint(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="sprint in sprints" :key="sprint" :value="sprint">
                {{ sprint }}
              </option>
            </select>
            <svg
              class="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
          <label for="task-search" class="relative block">
            <span class="sr-only">Zoek taken</span>
            <svg
              class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="11" cy="11" r="6" />
              <path d="m20 20-4.2-4.2" />
            </svg>
            <input
              id="task-search"
              v-model="search"
              class="h-10 w-64 rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none placeholder:text-gray-400 focus:border-primary-400 focus:ring-3 focus:ring-primary-100"
              placeholder="Zoek taken..."
            />
          </label>
          <button
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-3 focus:ring-primary-200"
            @click="createTask"
          >
            <svg
              class="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nieuwe taak
          </button>
        </div>
      </header>

      <p
        v-if="errorMessage && !isModalOpen"
        class="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        {{ errorMessage }}
      </p>

      <section class="grid grid-cols-4 gap-5">
        <section
          v-for="column in columns"
          :key="column.id"
          class="min-h-95 rounded-xl border p-3 transition-colors max-h-[calc(100dvh-6rem)] h-full overflow-y-auto"
          :class="
            activeDropColumn === column.id
              ? 'border-primary-300 bg-primary-50'
              : 'border-gray-200 bg-gray-50/70'
          "
          @dragover.prevent="activeDropColumn = column.id"
          @dragleave="activeDropColumn = null"
          @drop="dropOnColumn($event, column.id)"
        >
          <div class="mb-2 flex items-center justify-between px-1 py-1">
            <div class="flex items-center gap-2">
              <span class="size-2.5 rounded-full" :class="column.dot" />
              <h2 class="font-semibold text-gray-800">{{ column.name }}</h2>
              <span
                class="rounded-md px-1.5 py-0.5 text-xs font-semibold"
                :class="column.badge"
                >{{ tasksForColumn(column.id).length }}</span
              >
            </div>
          </div>

          <div class="space-y-3">
            <article
              v-for="task in tasksForColumn(column.id)"
              :key="task.id"
              draggable="true"
              class="group cursor-grab rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md active:cursor-grabbing"
              :class="draggedTaskId === task.id ? 'opacity-40' : ''"
              @dragstart="startDrag($event, task.id)"
              @dragend="endDrag"
              @click="editTask(task)"
            >
              <div class="mb-3 flex items-start justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-if="task.jiraKey"
                    class="rounded-md bg-primary-50 px-2 py-1 text-[11px] font-bold tracking-wide text-primary-700"
                    >{{ task.jiraKey }}</span
                  >
                  <span
                    v-if="hasDuplicateJiraKey(task)"
                    class="inline-flex size-5 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-600"
                    title="Deze Jira-key komt meerdere keren voor"
                    aria-label="Deze Jira-key komt meerdere keren voor"
                    >!</span
                  >
                  <span
                    class="rounded-md bg-gray-100 px-2 py-1 text-[11px] font-semibold tracking-wide text-gray-500"
                    >Sprint {{ task.sprint }}</span
                  >
                </div>
                <button
                  type="button"
                  class="-mr-1 -mt-1 rounded-md p-1 text-gray-300 opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 focus:opacity-100"
                  title="Taak verwijderen"
                  @click.stop="deleteTask(task)"
                >
                  <svg
                    class="size-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M3 6h18M9 6V4h6v2m-7 0 1 14h6l1-14" />
                  </svg>
                </button>
              </div>
              <h3
                class="truncate font-semibold leading-snug text-gray-800"
                :title="task.title"
              >
                {{ task.title }}
              </h3>
              <p
                v-if="task.description"
                class="mt-2 line-clamp-2 text-sm leading-relaxed text-gray-500"
              >
                {{ task.description }}
              </p>
              <div v-if="task.link" class="mt-3 flex items-center gap-1.5">
                <a
                  :href="task.link"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-800 hover:underline"
                  @click.stop
                >
                  <svg
                    class="size-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path
                      d="M10 14a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2"
                    />
                    <path
                      d="M14 10a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.2-1.2"
                    />
                  </svg>
                  Open link
                </a>
                <button
                  type="button"
                  class="rounded-md p-1 text-gray-400 transition hover:bg-primary-50 hover:text-primary-600"
                  :aria-label="
                    copiedTaskId === task.id
                      ? 'Link gekopieerd'
                      : 'Link kopiëren'
                  "
                  :title="
                    copiedTaskId === task.id ? 'Gekopieerd' : 'Link kopiëren'
                  "
                  @click.stop="copyTaskLink(task)"
                >
                  <svg
                    v-if="copiedTaskId !== task.id"
                    class="size-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <rect x="9" y="9" width="11" height="11" rx="2" />
                    <path
                      d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                    />
                  </svg>
                  <svg
                    v-else
                    class="size-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                </button>
              </div>
            </article>

            <div
              v-if="!tasksForColumn(column.id).length"
              class="rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-400"
            >
              Laat hier een taak vallen
            </div>
          </div>
        </section>
      </section>
    </div>

    <dialog
      v-if="isModalOpen"
      open
      aria-labelledby="task-modal-title"
      class="fixed inset-0 z-50 flex h-screen w-screen max-w-none items-center justify-center bg-gray-950/35 p-5"
      @click.self="closeModal"
      @cancel.prevent="closeModal"
    >
      <section class="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div class="mb-6 flex items-start justify-between gap-5">
          <div>
            <p
              class="text-xs font-bold uppercase tracking-[0.16em] text-primary-600"
            >
              {{ editingTask ? "Taak bewerken" : "Nieuwe taak" }}
            </p>
            <h2
              id="task-modal-title"
              class="mt-1 text-xl font-semibold text-gray-900"
            >
              {{ editingTask ? "Werk je taak bij" : "Voeg een Jira-taak toe" }}
            </h2>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Sluiten"
            @click="closeModal"
          >
            <svg
              class="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <form class="space-y-5" @submit.prevent="saveTask">
          <label for="task-title" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Titel <span class="text-red-500">*</span></span
            >
            <input
              id="task-title"
              v-model="form.title"
              autofocus
              class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-primary-500 focus:ring-3 focus:ring-primary-100"
              placeholder="Bijv. Login-flow controleren"
            />
          </label>
          <label for="task-jira-key" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Jira-key</span
            >
            <input
              id="task-jira-key"
              v-model="form.jiraKey"
              class="h-11 w-full rounded-lg border px-3 font-mono text-sm uppercase outline-none transition placeholder:font-sans placeholder:normal-case placeholder:text-gray-400"
              :class="
                existingJiraWarning
                  ? 'border-amber-400 focus:border-amber-500 focus:ring-3 focus:ring-amber-100'
                  : 'border-gray-300 focus:border-primary-500 focus:ring-3 focus:ring-primary-100'
              "
              :aria-describedby="
                existingJiraWarning ? 'task-jira-warning' : undefined
              "
              placeholder="Bijv. EDATA-123"
            />
            <span
              v-if="existingJiraWarning"
              id="task-jira-warning"
              class="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-700"
            >
              <span
                class="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[10px] font-bold"
                aria-hidden="true"
                >!</span
              >
              {{ existingJiraWarning }}
            </span>
          </label>
          <label for="task-link" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Link</span
            >
            <input
              id="task-link"
              v-model="form.link"
              type="url"
              class="h-11 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-primary-500 focus:ring-3 focus:ring-primary-100"
              placeholder="https://..."
              @input="fillJiraKeyFromLink"
            />
            <span class="mt-1.5 block text-xs text-gray-400"
              >Een EP-code in de link wordt automatisch als Jira-key
              ingevuld.</span
            >
          </label>
          <label for="task-sprint" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Sprint</span
            >
            <select
              id="task-sprint"
              v-model="form.sprint"
              class="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-primary-500 focus:ring-3 focus:ring-primary-100"
            >
              <option v-for="sprint in sprints" :key="sprint" :value="sprint">
                Sprint {{ sprint }}
              </option>
            </select>
          </label>
          <label for="task-status" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Plaats in</span
            >
            <select
              id="task-status"
              v-model="form.status"
              class="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none transition focus:border-primary-500 focus:ring-3 focus:ring-primary-100"
            >
              <option
                v-for="column in columns"
                :key="column.id"
                :value="column.id"
              >
                {{ column.name }}
              </option>
            </select>
          </label>
          <label for="task-description" class="block">
            <span class="mb-1.5 block text-sm font-medium text-gray-700"
              >Notities</span
            >
            <textarea
              id="task-description"
              v-model="form.description"
              rows="4"
              class="w-full resize-none rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-gray-400 focus:border-primary-500 focus:ring-3 focus:ring-primary-100"
              placeholder="Context, acceptatiecriteria of een link..."
            />
          </label>
          <p
            v-if="errorMessage"
            class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {{ errorMessage }}
          </p>
          <div class="flex justify-end gap-3 border-t border-gray-100 pt-5">
            <button
              type="button"
              class="h-10 rounded-lg px-4 text-sm font-semibold text-gray-600 transition hover:bg-gray-100"
              @click="closeModal"
            >
              Annuleren
            </button>
            <button
              type="submit"
              class="inline-flex h-10 items-center rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="isSaving"
            >
              {{
                isSaving
                  ? "Opslaan..."
                  : editingTask
                    ? "Wijzigingen opslaan"
                    : "Taak toevoegen"
              }}
            </button>
          </div>
        </form>
      </section>
    </dialog>

    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="translate-y-2 opacity-0"
    >
      <p
        v-if="copiedTaskId"
        class="fixed bottom-5 right-5 z-60 inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3.5 py-2.5 text-sm font-medium text-white shadow-lg"
      >
        <svg
          class="size-4 text-emerald-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
        >
          <path d="m5 12 4 4L19 6" />
        </svg>
        Link gekopieerd
      </p>
    </Transition>
  </main>
</template>
