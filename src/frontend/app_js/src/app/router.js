import { createRouter, createWebHashHistory } from 'vue-router';

import AppTabsLayout from './layout_app_tabs';
import { repoStatus, repoActions } from './app_context';
import { setupBackNavigation } from './back_navigation';

import PageWelcome from './apptab_welcomeview/index';
import PageFiles from './apptab_filesview/index';
import PageFilesLocalList from './page_files_local_list/index';
import PageFilesWithinRevisionList from './page_files_within_revision_list/index';
import PageRevisionsList from './page_revisions_list/index';
import PageVersionCompare from './page_version_compare/index';
import PageRevisionDetail from './page_revision_detail/index';
import PageHistory from './apptab_historyview/index';
import PageGitignore from './window_repoinitview/section_gitignore';
import PagePackcompression from './apptab_packcompression/index';
import PageListPackObjects from './page_pack_list_objects/index';
import PageTools from './apptab_tools/index';
import PageToolsHome from './apptab_tools/page_tools_home/index';
import PageTestInputTypes from './page_test_input_types/index';
import PageTestBackendJobs from './page_test_backend_jobs/index';

// Shared props passed to every tab route component, so they keep receiving
// repoStatus/repoActions exactly as before (they still declare them as props).
// Nested page routes (files/history/... children) are added in a later phase and
// will extend these props with their own params via a `props: route => ...`.
const routeProps = { repoStatus, repoActions };

// For the Files-tab route: repoStatus/repoActions + the `/browse` namespace
// (still 'worktree' internally, even though the URL no longer shows it) + the
// decoded path (a string) + the route name to navigate back into.
const fileProps = namespace => route => ({
  ...routeProps,
  namespace,
  path: (route.params.path || []).join('/'),
  navigateTo: route.name,
});

const revisionProps = route => ({ ...routeProps, hash: route.params.hash });

const compareProps = route => ({ ...routeProps, hashLeft: route.params.hash1, hashRight: route.params.hash2 });

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: { name: 'home' } },
    {
      path: '/',
      component: AppTabsLayout,
      children: [
        { path: 'home',       name: 'home',       component: PageWelcome,         props: routeProps },
        { path: 'files', name: 'files', component: PageFiles, redirect: { name: 'files-worktree' }, children: [
            { path: ':path(.*)*', name: 'files-worktree', component: PageFilesLocalList, props: fileProps('worktree') },
        ]},
        { path: 'history', name: 'history', component: PageHistory, props: routeProps, redirect: { name: 'history-list' }, children: [
            { path: '', name: 'history-list', component: PageRevisionsList, props: routeProps },
            { path: 'cmp/:hash1/:hash2', name: 'history-compare', component: PageVersionCompare, props: compareProps },
            { path: ':hash/files', name: 'history-revision-files', component: PageFilesWithinRevisionList, props: revisionProps },
            { path: ':hash', name: 'history-revision', component: PageRevisionDetail, props: revisionProps },
        ]},
        { path: 'gitignore',  name: 'gitignore',  component: PageGitignore,       props: routeProps },
        { path: 'packstatus', name: 'packstatus', component: PagePackcompression, redirect: { name: 'packstatus-list' }, children: [
            { path: '', name: 'packstatus-list', component: PageListPackObjects, props: routeProps },
        ]},
        { path: 'tools', name: 'tools', component: PageTools, redirect: { name: 'tools-home' }, children: [
            { path: '', name: 'tools-home', component: PageToolsHome, props: routeProps },
            { path: 'test-input-types', name: 'tools-test-input-types', component: PageTestInputTypes, props: routeProps },
            { path: 'test-backend-jobs', name: 'tools-test-backend-jobs', component: PageTestBackendJobs, props: routeProps },
        ]},
      ],
    },
  ],
});

setupBackNavigation(router);

export default router;
