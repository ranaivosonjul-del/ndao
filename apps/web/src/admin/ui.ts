import { reactive } from 'vue';

export const ui = reactive({
  toast: null as null | { message: string; error: boolean },
  question: null as null | {
    title: string;
    message: string;
    danger: boolean;
    labels?: { ok: string; cancel: string };
    resolve: (ok: boolean) => void;
  },

  notify(message: string, error = false) {
    this.toast = { message, error };
    const current = this.toast;
    setTimeout(() => {
      if (this.toast === current) this.toast = null;
    }, error ? 7000 : 3000);
  },
  fail(error: unknown) {
    this.notify((error as Error).message, true);
  },
  ask(title: string, message: string, danger = true, labels?: { ok: string; cancel: string }) {
    return new Promise<boolean>((resolve) => {
      this.question = { title, message, danger, labels, resolve };
    });
  },
  answer(ok: boolean) {
    this.question?.resolve(ok);
    this.question = null;
  },
});
