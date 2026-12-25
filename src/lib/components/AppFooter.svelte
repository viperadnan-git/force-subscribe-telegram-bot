<script lang="ts">
import PageFooter from "$ui/patterns/PageFooter.svelte";
import Link from "$ui/primitives/Link.svelte";
import { project } from "../project";
</script>

<PageFooter>
    Free and open source.
    <Link href={project.repo}>See the code on GitHub</Link>
</PageFooter>
