# 初回公開手順

この手順はメンテナー向けです。GitHubへのアップロードとnpmへの公開はメンテナーが実行します。

## 1. 公開前の確認

現在のパッケージ名は `shopping-receipt-parser`、バージョンは `0.1.0`、リポジトリURLは `https://github.com/LimeIvy/shopping-receipt-parser` です。

```sh
npm view shopping-receipt-parser version --registry https://registry.npmjs.org/
npm ci
npm test
npm run test:browser
npm audit
npm pack --dry-run
```

ブラウザテストの初回実行前に `npx playwright install --with-deps chromium firefox webkit` を行います。GPU環境での速度比較は任意です。

npmがE404を返した場合は現在公開されているバージョンが確認できなかった状態です。実際に公開するまで名前を確保したことにはならないため、公開直前にも確認してください。

- `package.json` の名前、バージョン、author、repository、homepage、bugsが確定している
- MITライセンスと第三者のライセンス表記が適切である
- READMEのコード例が利用できる
- 配布一覧に評価画像、注釈、OCR結果、秘密情報がない

## 2. GitHubへPublicリポジトリを作成

GitHubのNew repository画面で、所有者と名前を確認して `shopping-receipt-parser` を作成します。VisibilityはPublic、READMEやライセンスの自動生成はオフにします（ローカルに既存ファイルがあるため）。

現在のフォルダにGit履歴がない場合の例です。

```sh
git init -b main
git status --short --ignored
git add package.json package-lock.json vite.config.js src test example README.md README.en.md DEVELOPMENT.md CHANGELOG.md LICENSE THIRD_PARTY_NOTICES.md PUBLISHING.md .gitignore .github
git diff --cached --stat
git diff --cached --name-only
git commit -m "Initial release"
git remote add origin https://github.com/LimeIvy/shopping-receipt-parser.git
git push -u origin main
```

既存リポジトリに追加する場合は `git init` と `git remote add` を省き、ブランチ・リモートを確認してください。

GitHub上で公開されたファイルとCIの結果を確認します。評価画像や注釈データ、認識結果はアップロードしません。

## 3. npmへ初回公開

npmアカウントを作成し、メール確認と2要素認証（2FA）を設定してください。

```sh
npm login
npm whoami
npm pack --dry-run
npm publish --access public
```

`prepublishOnly` で単体テストが実行されます。公開時の2FA認証はnpmの案内に従ってください。

公開後は次を実行し、別のプロジェクトでインストールできることを確認します。

```sh
npm view shopping-receipt-parser version
npm install shopping-receipt-parser
```

パッケージページは https://www.npmjs.com/package/shopping-receipt-parser です。

## 4. GitHub Release

初回公開に対応するタグは `v0.1.0` です。

```sh
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin v0.1.0
```

GitHubのReleasesからタグを選択し、CHANGELOGに沿ってリリースを作成します。今後の更新時はSemVerに沿ってバージョンを上げてから公開します。同じパッケージ名とバージョンの組み合わせは再公開できません。

## 5. 将来の自動公開（任意）

必要になった段階でnpm Trusted Publishingを設定できます。GitHub Actionsを発行元として指定し、OIDCで認証する方式です。現時点のワークフローはテスト専用です。

参照

- [GitHubへのローカルコードの追加](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
- [npmのPublicパッケージ公開](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/)
- [npmの2FA](https://docs.npmjs.com/about-two-factor-authentication/)
- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
