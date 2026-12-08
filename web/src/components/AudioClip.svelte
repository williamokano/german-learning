<script lang="ts">
  /**
   * The <audio-play> player for exercise audio. Practice: seek, restart and speed,
   * unlimited replays. Exam (the ExamSimulator): two replays and no seeking or speed
   * control, like the real Hören part (#483).
   */
  let { src, exam = false }: { src: string; exam?: boolean } = $props();
</script>

{#if exam}
  <audio-play data-src={src} data-enable-replay="1" data-replay-limit="2"></audio-play>
{:else}
  <audio-play data-src={src} data-enable-replay="1" data-enable-seeking="1"></audio-play>
{/if}
