# Play Store release

Package `com.oclabs.openchat`, Computism Play Console account.

The build produces two artifacts from one release key (`~/keys/openchat-upload.jks`
locally, `ANDROID_UPLOAD_KEYSTORE_BASE64` and friends in CI):

- `openchat_<version>_full.apk` — hand-distributed, `OC_OTA_UPDATES=minor`
- `openchat_<version>_store.aab` — uploaded to Play, `OC_OTA_UPDATES=patch`

A device can hold only one of them. They carry different signatures once Play
re-signs the bundle, so moving between the two channels needs an uninstall.

## v3 mobile for closed testing

Until the cutover (#10383) a tagged `-android` release ships the v2 mobile UI. To
put v3 mobile on a testing track, run the workflow by hand:

```
gh workflow run android_release.yaml --ref master -f version=2.0.NNNN -f layout=v3-mobile
```

Nothing is published. Both files are artifacts of the run; upload the AAB to the
testing track in the Play Console.

- The version must be at least `https://oc.app/version`. The shell keeps an
  over-the-air bundle that is newer than itself, and that bundle is the v2 UI.
- Play takes each version once, so every upload needs a new one. No later website
  or Android release may use it.
- The build takes no over-the-air updates. Testers get newer code from the next
  upload.
- Do not promote it to production.

## Blocking: assetlinks after the first upload

Play App Signing is mandatory for new apps. Google re-signs every download with
an app signing key it generates, so **the certificate on an installed Play build
is not the one in `frontend/app/assetlinks.json` today**. That file currently
lists the upload key.

Until it lists Google's, Play-installed builds have no App Links and, because the
statement also claims `get_login_creds`, **no passkeys**. Passkey sign-in is the
main route for these users, so this is a day-one break, not a cosmetic gap.

It cannot be fixed in advance: the app signing key does not exist until the first
bundle is uploaded. The order is therefore:

1. Upload the AAB to an internal testing track.
2. Play Console → Setup → App integrity → read the **app signing key** SHA-256
   (not the upload key, which is also shown there).
3. Add it to the `com.oclabs.openchat` entry in `frontend/app/assetlinks.json`,
   keeping the upload key fingerprint so hand-distributed APKs keep working.
4. Deploy the website so `https://oc.app/.well-known/assetlinks.json` serves it.
5. Verify on a device installed from Play: deep links open in the app, and
   passkey sign-in completes.
6. Only then promote to production, and only then publish the APK.

Step 6 covers both channels deliberately. Nothing carrying the new package name
should reach a user before the deployed `assetlinks.json` lists it, or that user
installs an app with no App Links and no passkeys and has to wait for a website
deploy to fix it. That includes the hand-distributed APK, whose own fingerprint
is already in the file but whose package name is not claimed until it deploys.

`com.oc.app` keeps its own entry with the old fingerprints so existing sideloaded
installs are unaffected.

## Sideloaded installs on the old package

Builds before the rename are `com.oc.app` with `OC_OTA_UPDATES=major` compiled in.
Android treats the renamed app as unrelated software, so those installs:

- keep applying web updates over the air indefinitely, so they stay usable until
  the first major release
- **break at the first major release.** They have `OC_OTA_UPDATES=major` compiled
  in, meaning "take anything newer", and they poll the same
  `oc.app/downloads/full-<version>.zip`. So they will download a bundle that by
  definition requires a newer shell, and no APK will ever again carry that
  package name for them to get one from. The strategy that protects the new
  sideloaded build (`minor`) is not on those devices.
- never receive native fixes again, since no APK will ever have that package name
- see none of the update prompts added for the new package
- will, if the user also installs the new app, hold a second valid FCM token for
  the same account, and both apps will ring

`LegacyInstallBanner.svelte` reaches these users through the one channel still
open to them, the OTA bundles they keep taking. It probes for `get_shell_version`,
which was added with the rename and so is absent from any orphaned shell, and asks
them to reinstall and then uninstall the old app. It has to be published on a
patch release and taken up BEFORE the major that strands them, not alongside it.

Adoption cannot be measured: nothing distinguishes an old install from a new one
server-side. Assume some devices never migrate.

The break is not hypothetical and it has a deadline: it lands the day a major
website version is published. Either the migration is announced and taken up well
before then, or the first major bundle must not be published at
`downloads/full-<version>.zip` where the old app will find it.

Nothing in the app can fix this, because the code deciding it is already on the
device. **Decision (2026-09-04): handle it with an announcement**, published where
those users will see it, carrying the new APK link and telling people to uninstall
the old app rather than run both. Expect duplicate notifications from anyone who
ignores that until they do.

Removing the `com.oc.app` client from `google-services.json` would stop the
duplicates by silently killing push for everyone still on the old build. Do not.
