git reset HEAD~1
rm ./backport.sh
git cherry-pick b3f62b6b6db5726b57859bac65434943d82d6314
echo 'Resolve conflicts and force push this branch.\n\nTo backport translations run: bin/i18n/merge-translations <release-branch>'
