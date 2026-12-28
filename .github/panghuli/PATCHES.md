# Fork patches

Base release: v2.31.0. The main branch mirrors gitroomhq/postiz-app. Merge upstream release tags into dev with a merge commit.

- Transitional upstream commits through aaa3f556 preserve the deployed OAuthAuthorization.platform column and single-platform MCP behavior. Keep ancestry until the next release contains those commits. No database downgrade during migration.
- Packaging: .github/panghuli and .github/workflows/panghuli-* supply checks, native amd64 and arm64 builds, private image releases and mirror monitoring. Dockerfile.dev is unchanged. The old main image workflow is retired.
- Repository hygiene: ignore .worktrees/ for isolated patch development.
- External channels: [catalog and manual handoff](../../docs/external-providers.md) share one adapter and a reminder workflow. Revisit when upstream supports runtime providers ([#534](https://github.com/gitroomhq/postiz-app/issues/534)).
