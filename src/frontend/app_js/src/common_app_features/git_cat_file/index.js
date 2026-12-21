








// function gitEntryType(mode) {
//     const m = parseInt(mode, 8);
//     if(m===0)
//         return "nocontent";
//     const type = m & 0o170000;

//     switch (type) {
//         case 0o100000:
//             return "blob";       // regular file
//         case 0o120000:
//             return "symlink";
//         case 0o160000:
//             return "gitlink";    // submodule
//         case 0o040000:
//             return "tree";       // directory
//         default:
//             return "unknown";
//     }
// }


// cat-file is the canonical example of the streaming "job / pipe" pattern.
// See docs/streaming-jobs.md for the full model. The golden rule here:
//
//   START DRAINING THE NEXT PARTICIPANT BEFORE AWAITING THE CURRENT ONE.
//
// `catFileTextconvRawtext` pipes  git cat-file | textconv  by (1) starting the
// producer job, (2) waiting only for its download URL, (3) PUTting the textconv
// request onto that URL to attach the consumer, (4) waiting only for the
// consumer's download URL, (5) GETting the consumer's output to drain it, and
// only then (6) awaiting all promises together with Promise.all. Awaiting a job's
// completion before its output is being consumed would block the producer on a
// full OS pipe buffer (deadlock).
const useCatFile = (getAppSetupExports) => {

    async function catFileBinary(resourceSpec,filename=null) {
        const {repoActions} = getAppSetupExports();
        filename = filename || `${resourceSpec}`.replace(/^\w+:/ig,'').replace(/\/\\/ig,'/').split('/').pop();
        const isEmpty = !resourceSpec;
        const isFromWorkTree = !isEmpty && /^worktree:.*/.test(resourceSpec);
        const isBlobEmpty = isEmpty || ( !isFromWorkTree && /^0+$/.test(resourceSpec) );
        if( isEmpty || isBlobEmpty )
            return new Uint8Array([]);
        const gitCommandArgs = isFromWorkTree ? ['cat',resourceSpec.replace(/^worktree:/,'')] : ['git','cat-file','blob',resourceSpec];
        const jobData = await repoActions.executeGitBinaryCommand(gitCommandArgs,{is_binary:true,is_interactive:true,stdout_chunk_size:8192,stderr_chunk_size:8192});
        // toBytes encodes consume-before-await: it drains the stream then awaits done.
        const result = await jobData.toBytes(filename);
        if( (jobData.exit_code!==0) || (!!jobData.stderr) ) {
            const msg = `cat-file: failed with exit_code ${jobData.exit_code}: ${jobData.stderr}`;
            throw new Error(msg);
        }
        return result;
    }


    async function catFileTextconvRawtext(resourceSpec,filename=null,params={}) {
        const {repoActions} = getAppSetupExports();
        const isEmpty = !resourceSpec;
        const isFromWorkTree = !isEmpty && /^worktree:.*/.test(resourceSpec);
        const isBlobEmpty = isEmpty || ( !isFromWorkTree && /^0+$/.test(resourceSpec) );
        if( isEmpty || isBlobEmpty )
            return new TextDecoder('utf-8').decode(new Uint8Array([]));
        filename = filename || `${resourceSpec}`.replace(/^\w+:/ig,'').replace(/\/\\/ig,'/').split('/').pop();
        const gitCommandArgs = isFromWorkTree ? ['cat',resourceSpec.replace(/^worktree:/,'')] : ['git','cat-file','blob',resourceSpec];
        const jobData = await repoActions.executeGitBinaryCommand(gitCommandArgs,{is_binary:true,is_interactive:true,stdout_chunk_size:8192,stderr_chunk_size:8192});
        const processor = params && params.processor;
        const pipeArgs = [ 'textconv', '--filename', filename, ...( processor ? ['--processor', processor] : [] ) ];
        // pipe() encodes consume-before-await: it awaits the producer's stream URL
        // (not completion) and PUTs the textconv request onto it, starting the drain.
        let pipeJobRequestPlaced;
        try {
            pipeJobRequestPlaced = await jobData.pipe(pipeArgs);
        } catch(e) {
            repoActions.logError(`textconv: failed to attach processor: ${e}`);
            throw e;
        }
        const pipeJobId = pipeJobRequestPlaced.job_id;
        const pipeJobData = await repoActions.attachToRunningCommand(pipeJobId,{parentJobId:jobData.job_id,is_binary:true,is_interactive:true});

        // toText encodes consume-before-await one stage down: it drains the consumer's
        // stdout then awaits the consumer's completion. Await the producer's promise
        // together with it (never before), then check both exit codes.
        const [ , result ] = await Promise.all([
            jobData.promise,
            pipeJobData.toText(filename),
        ]);

        if( (jobData.exit_code!==0) || (!!jobData.stderr) ) {
            const msg = `cat-file: failed with exit_code ${jobData.exit_code}: ${jobData.stderr}`;
            throw new Error(msg);
        }
        if( (pipeJobData.exit_code!==0) || (!!pipeJobData.stderr) ) {
            const msg = `textconv: failed with exit_code ${pipeJobData.exit_code}: ${pipeJobData.stderr}`;
            throw new Error(msg);
        }

        return result;
    }

    async function catFileTextconv(resourceSpec,filename,params={}) {
        const {repoActions} = getAppSetupExports();
        const textconvOutputs = await catFileTextconvRawtext(resourceSpec,filename,params);
        const content = await repoActions.textconvParseHeaders(textconvOutputs);
        return content;
    }

    return {
        repoActions: {
            catFileBinary,
            catFileTextconv,
        },
    };

};

export default useCatFile;


