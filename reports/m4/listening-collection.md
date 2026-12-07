# Fixed listening collection

The collection contains 100 independent random 32-byte DNA values generated
once with Node crypto.randomBytes, without selecting for musical quality.
The browser generates SVG and stereo WAV locally using the pinned music v2
decoder. Each track retains DNA, traits, duration, render options, event count
and SNG1 digest. Reference WAV hashes describe the generator environment;
floating-point audio can vary across runtime environments.

- Collection ID — m4-100
- Music version — 2
- WASM SHA-256 — 69df207a3e6ebfc5bf98f46ef26aabe3ebf2266bd9d212ea8eb374f79a8706c0
- Manifest SHA-256 — 9696f8d757fc902b4a7ba78cc4118c73bfbd028a1596f716775f01d439484fc7
- Combined duration — 73.5 minutes

## User flow

Open Listening room, choose a track and select Generate music. Rate it from
1 to 5, indicate whether you listened to the end, and optionally add a comment.
The player marks the end-of-track response yes on natural completion; you can
change it yourself. Select favorites and answer the optional overall questions.
Export Markdown or copy the forum reply, then paste it into the proposal thread.

Only rated tracks enter the exported ratings table and averages. A browser-local
anonymous ID and shuffled order are retained with ratings in localStorage.
Responses are scoped to this collection and decoder release. Use one browser
profile per listener; storage deletion removes local responses. Export first.
Corrupt saved data is preserved and surfaced as an error. No responses are sent
to a server. Public forum posting remains a manual user action.

## Reproduction

Build the pinned seedsong-js dependency using npm run setup. The collection
manifest is already included and is not regenerated during setup or deployment.
The generator scripts/generate-listening.mjs documents the one-time creation
procedure and refuses to overwrite this collection. It performs local render
checks to record reference metadata and saves only the manifest.

Run npm test for deterministic metadata, persistence and Markdown export tests.
With an attached graphical display, run npm run test:browser -- listening.spec.ts.

| Track | DNA | Duration (s) |
| --- | --- | --- |
| 001 | 6301596bc7c641fae523f86c85638e62f5e7be7ae168672f45156013362fe5d5 | 63.76 |
| 002 | 135c1cb199973ccb936f9afdcbf24aa9ba29e7c13597b5e98a2cc39b3b3d6b53 | 55.38 |
| 003 | ca2dbaabad75c33f5b22b14b50957132615bd3af23d168b8bebd79f4d2bffaea | 37.87 |
| 004 | 814033d7d960d9c242cef0a42fac29a5ccfe529e8cb3890e83f8a79d2def8b61 | 32.27 |
| 005 | c227123858a97279d7ab990043459cf3bf2fdfde327d7d425f96c7e9aefc01f0 | 40.09 |
| 006 | 38c392db5d959aea8d8955acf3853858a7e903d660a33fa1f36e08af139159d0 | 42.59 |
| 007 | bf439cabfc9d304e0962798af7a192533cc9121733b24771016a3114c8c5b132 | 31.54 |
| 008 | 73bbb1ac8760b315fa6b3b1e05e2bd64364c7b5bd881f855ee6c48019381163e | 46.12 |
| 009 | baf57cc643f2723786b1179cb9c32fed1108bc5c95fb9358acee63b932cf9f1b | 62.75 |
| 010 | 9b2b149c7c5de23405259d0f7982793bba72b4d2c7220815a008acf0a73ee89b | 38.29 |
| 011 | cbb853616a4cf7983e5b589c077dd32a65a4845814e4e37d298df2421f474278 | 48.13 |
| 012 | 207dd2a8c6bf27e59e442f8c8dc6552bd00fab6d498c2edefac6fcd0c12d09ec | 38.22 |
| 013 | 8fd6788c9d43b2ed1d7e51a26e855d4982129ed301d162d91298bfca41fe8363 | 35.59 |
| 014 | 55638f31d25ff12bbbe3e63257b6e1c7f0a3d0c046ac69dad1b959e244320272 | 50.53 |
| 015 | 89309f87b9ab86c9ac2f219012d3107cf5ed856f48f7e1ff97bc5f9395f43e05 | 36.86 |
| 016 | 74edeb06770317e0ac6b558ae13676dd45c4c15b8efa1048b7275fa4398ff277 | 29.74 |
| 017 | 2d877c58d567b2b4027ecd631faa02eb75dab843577fc0b791e257296973a766 | 34.72 |
| 018 | 115047a0e36603e5679fd5819ba072eec645974c6ef409afa64cdac44e4511b9 | 28.73 |
| 019 | 3ce7873bb0ede7b27db561d7a9443eb5b5c9edffd0061e8a6f133e53e52dfff5 | 31.1 |
| 020 | d04244ceed46b9911ceeacc46b2a6471e4a5f5a0d155913af7c3454c8f892b03 | 31.54 |
| 021 | 2b36ae49a2268cab81771f223c179c03a5796ee281711781bbab155dc0167462 | 35.0 |
| 022 | be0767dd58db2e1b4bfebd57675c5acca90c56fba510b76c7f5812d39655bb6f | 58.61 |
| 023 | f136a2b8924c9781aca0f9e0feee8708168552f39d5991acd7e987c667160dd4 | 34.98 |
| 024 | ee78ada3350a5d106f2625c85ace2495a8da9df139faf7ff9b4e005447e54f42 | 40.09 |
| 025 | 8b3c2fe0f4464bbbcf0774d45e93afedf0e0a4d15fbc562eb811740714df9b88 | 33.3 |
| 026 | c5bd300dc216395b37acd0d3ae59a5cafc2430d6d85db9212c5d3f3a1d3062f0 | 45.09 |
| 027 | a585805614a04729038a0cd88eea2bf395a71e29d8d91bca48721e3e97ea09ad | 35.59 |
| 028 | a46dd8f477ac80fa313a1920a91d377b86882e88851c358159759a5de08b39c3 | 44.94 |
| 029 | 0e65f9f82121e6fa1f39fdbe1e8e03f2fa4047834a6d2e3ae9ad2483b07c7e9d | 49.3 |
| 030 | 0800f93929c14ba0284d2af630877dd32c953a93b4c4560ecfda17e51882c609 | 64.8 |
| 031 | 4bffde2ec7dee2f266e55135723571e5cdca86e346b26141ce03e87dc939c181 | 54.63 |
| 032 | bd70522b20a7aa3647789611f72907e404fb5e2fc6fd72253eaabdaaaf121e8e | 43.5 |
| 033 | a34f4fb05b7522e2360526d20b57e35bb972d17f2c362e6414d28c149dd09dcb | 28.93 |
| 034 | f83460c3fb90badd19ffe93000b4ecd5eeafb43fab2e56be32fa312d4bb9a618 | 35.39 |
| 035 | 39e59aabea6f3c83bc1a58e0a8e0cdae8834efb2febc19898fcc4de09a39fd4b | 31.55 |
| 036 | 8f361f8b97e0681570e8dc7cf8aec3d2347e036b1182eee8a66918b610efc665 | 34.98 |
| 037 | 38cb6d7d4a1b532431a0fbc5b19f063c0305ceef12ea9d38d5f7ccdf188e79c1 | 39.32 |
| 038 | 6e81d4460bcd2ee2f2c7e913cfc6de4335255bde53e475e2c532935448cd9cd6 | 36.86 |
| 039 | b93613506534c04dbdaf549344eb8ac61bd79f527de2c3487ad5411bdab1fc3a | 34.98 |
| 040 | 0ff4366a7494d2a344ce0b7068e4b52c3e42e4f100f54d426207c3f30de687a7 | 64.25 |
| 041 | b869580124de60bcea43f6423f3608ed66d7cc1ca43d8dbff21c348e21a1a3df | 47.01 |
| 042 | 64aaf56023787ec034c0240b41e128541c824c6026a78fd32acc46d34bdb6a9e | 57.77 |
| 043 | 448a2f3c8d20a0d10d135f2ca8d48bceb5fc0362ed3afcd82157adcbbbd23a98 | 34.12 |
| 044 | 878c8cbfb4e08dec3c0e7ff9acaac692fa6202fef2558d68bde59ff3bdb48801 | 33.57 |
| 045 | a4b1bc8c5a6f5b72b51d78af0f773fdf822019aef8ec5b08cd5c9eefafd72a01 | 52.5 |
| 046 | 05a9359a3387efc053199afce7c0dfe10f345eded6c55712b8602d16d7adecd5 | 58.61 |
| 047 | c9203e652adc6c15bf500f5913c3363599a6469764cb0010f22cb5097f86b0d7 | 43.04 |
| 048 | e6d676de0c1fc421b43dd9e0068ed711fe8a7df0d5519d236be40da64384a747 | 35.32 |
| 049 | 4138b0009ccd51a933ec87cad2312fad4ce0afe379f610a831a01c25b3685f91 | 34.44 |
| 050 | 4e16dd2a726a5de89a701ffb6543444dadddb2164f3bf54b91fab12c8848c466 | 47.76 |
| 051 | 21d009a706e3fdd575d47aec179e1380302ee1acfe25c5ad00a0a399385d1035 | 37.53 |
| 052 | a559809f49a3f97a0f86b43602f65b0f60adfdae058611263f7711493f56429b | 57.33 |
| 053 | 8f667a3c94f5220932452a68d532f1e506f20cf96c31de2e3191dbfe39a9a084 | 48.71 |
| 054 | 90bebf4b73024a20e2a6cbb046e001318c3a41686fbf1e3395950910e0152e84 | 44.94 |
| 055 | cc80674656a325037c2ee0c4006bbf76649c720aaf846f4b8929083b6bc526ba | 36.91 |
| 056 | fca5ead1a1b1aab0c085acb74a1290cc2b4229bff54177156a9be8939e8e0a72 | 62.31 |
| 057 | c9f804fdcb8db6f1a67d818c0c61b07e14bcaf946fcc182c542130cafd3c6000 | 60.38 |
| 058 | ebaec8d8e6dfb31600abfaeba9315275a9f7ad370b2aec29ba73b98a800ff66e | 54.69 |
| 059 | 8e28c6dbf05bb477794ea92527f6a8dcf6a2f0cd2c4e73ecfbae1d2f1a00f4ad | 39.4 |
| 060 | 91d27d2c2f2a34bda7d954daf138b463a7ef5c693c5dc97657f17ad8cdfd4185 | 36.86 |
| 061 | 4df660738344769816b8e162430de1d2c201d4b4a1e783c1e790ba1dfa6144d8 | 62.25 |
| 062 | f72c4aab08cc6ea72c99b53c1b34edababefc15ffd611811773f5c0cf93df904 | 38.22 |
| 063 | c8b681e9c2fed0287a40fad68c31be5a997e4a7f455a6f8a78165b9bd7dd1281 | 49.3 |
| 064 | 22379be73be9e897f90e29f927ec0d80d2d438de0b097f3ab8b466dcee644ab7 | 34.49 |
| 065 | 51563b98e7105de0bf89ad12c04b2956784fb47853163f0022f3259a4dff786c | 59.92 |
| 066 | cc371b72c68117c4c6e3ab567c23868180e94adfe9948b14bab86bb64a5adb21 | 34.69 |
| 067 | 9981a8984952148f1e19836bf403c69ac3e45fc046902c1cf6f19d10948944a7 | 36.86 |
| 068 | 356083061300974bcd92362a893fbd9a1fcea508baab01a710d1b9dc371a35c6 | 52.5 |
| 069 | 62627db083977ee90d7f02715a9acc7a6d05e084aafa2b61f0cad3ff0de8eed9 | 51.17 |
| 070 | 23bcd3c158e793183cc123f1d023771931b5426ebbca5fe61c615443a488f5d9 | 45.95 |
| 071 | dc21f379068b41bf3c75d64fa1aab0dace343450e40fcc9254594d87b22452f5 | 42.27 |
| 072 | 50b1fb99697a2540b92cf3591a94e86fa233f112724337989baacfb76140818e | 52.1 |
| 073 | e61e85b8cfd8864592552a83f29fee7171cc580342e618db765d2ee4ff46df69 | 43.97 |
| 074 | 534a0eb5a3d365b15264bcbfe0d88b9b0cedaa833ee4406d685117941d7ed6b7 | 29.98 |
| 075 | 4bb334ef750f657a335e7ffe4e1808ee96a0bd9c4c35265ef4979881fd2d2571 | 50.78 |
| 076 | a00fa6961457fb7d157bd993cea12f6ec568cfdc8e771c87c383d3865dd28a56 | 52.5 |
| 077 | 337c82622d2a4557e6f55b23db3790d7729bd29e5904ad70b63ccdc58fc1dd7a | 38.58 |
| 078 | 4554e57e58f777331902cafea547bd03cfc527b2af1660704f9bdf064153ab77 | 62.28 |
| 079 | a2b22ac8bf556e4fbf3b6faad34acdb624168968e170a3ba7a6b962f3f57b8a3 | 51.83 |
| 080 | d5c75892ef188c277c27861016fe4adff4cbc08a8cf7718ac134dd7caa2b1ed1 | 40.89 |
| 081 | dabc8ac88dc633b60ef5cb6d90e572fa1db77ece524a9f6f3c8728e5a9a32c7c | 45.6 |
| 082 | cc1b6f7dcc216bc51a33f98363ce0a0cd517b90abd131763e273b2dedc451356 | 45.09 |
| 083 | f9db6c66232e8c22c94042153926b9bd19a089297baa72612b4d5aae05a8b9ac | 34.12 |
| 084 | ede6667b0d9db3b960df3af3a2936e4ab09600b35e311025678d515f484aeeab | 31.3 |
| 085 | 86fe60de0b95a580cfa2e962824396fba9fe45bba9870f24c9064e08f686eadb | 55.38 |
| 086 | 9ea4fb338524262453648a78219a8e8a385f2b33b037f69902d2edffc3b9026a | 63.3 |
| 087 | 910f05b471a458e5231e521d8bc75f51955d60bd4b09e0a24e876751a1008b89 | 52.5 |
| 088 | abec7fab49edf02ce6fa1271d765f85c96b7f673d7b694e72262ecef10b8e280 | 29.73 |
| 089 | 7c4d5448eb5aa97449f1b8c316ced0a97d561676ef73305567b53e0cdd37a44f | 29.33 |
| 090 | 935c72b5757ed2c4adb07126742fdadd411edc2ea122731f990410ffe8b850d1 | 55.38 |
| 091 | cb6336b4c027882175391c921b762011478253d5000a4df695f89d45d32e4806 | 50.53 |
| 092 | 4fb6d1c9c6100a9d403439abe5754efc6c330edd99387a9cb29e4fca0765cd5d | 49.3 |
| 093 | a7b21c0f4f9c7cae0f76c6c73ce51f40798b9222868982277eb0a3ed920c4f36 | 51.83 |
| 094 | b61fa065efe4a23cb2bc05aaf0d20c0608ea63ce027ba070760323aa62d279ee | 43.52 |
| 095 | ec8d827914c4e6351d1f53e7ef5bac699a7c2dbc013c8ffc4c8cb546aaf1d3ea | 33.3 |
| 096 | 5afc90d747575fc7ee2f01e3ea06e6ccc3784d25c5be6796f0e4b5cd2f490d5f | 56.95 |
| 097 | 6a9fbd96c18b0ee3457888cdc5732bd47009f721632f1afb4be90506153f5c19 | 28.91 |
| 098 | d5f64c7540ba1a6bd45edf5d94d80addb6c3873a6480f9902a53ff7c690d1d58 | 62.25 |
| 099 | c228561d8909277bb05f7b46758c90bfa2712c3cca663fad525f1f3741eada71 | 39.7 |
| 100 | 68d6145e4e5c30a6e3de782b59601ae6351db74128cdbe4721f6d27666f2afe5 | 35.32 |
