"""Read a signed device build without installing it or printing identifiers."""
import argparse
import datetime
import plistlib
import subprocess
from pathlib import Path


def read_signed(command):
    return plistlib.loads(subprocess.run(command, check=True, capture_output=True).stdout)


def verify(app, host, distribution):
    try:
        subprocess.run(['codesign', '--verify', '--strict', str(app)], check=True, capture_output=True)
        signed = read_signed(['codesign', '-d', '--entitlements', ':-', str(app)])
        profile = read_signed(['security', 'cms', '-D', '-i', str(app / 'embedded.mobileprovision')])
        info = plistlib.loads((app / 'Info.plist').read_bytes())
        config = app / 'GoogleService-Info.plist'
        firebase = plistlib.loads(config.read_bytes()) if config.is_file() else {}
    except (OSError, subprocess.CalledProcessError, ValueError, plistlib.InvalidFileException):
        raise SystemExit('Cannot verify this signed iPhone .app and its embedded provisioning profile.')

    failures = []

    def check(name, ok):
        print(('PASS  ' if ok else 'FAIL  ') + name)
        if not ok:
            failures.append(name)

    allowed = profile['Entitlements']
    expiry = profile['ExpirationDate'].replace(tzinfo=datetime.timezone.utc)
    check('Profile valid until ' + expiry.date().isoformat(), expiry > datetime.datetime.now(datetime.timezone.utc))
    app_id = signed.get('application-identifier', '')
    check('Signed bundle and profile match', info.get('CFBundleIdentifier') == 'com.tradiemate'
          and app_id == allowed.get('application-identifier') and app_id.endswith('.com.tradiemate'))
    if distribution:
        check('App Store signing', not signed.get('get-task-allow') and not profile.get('ProvisionedDevices')
              and not profile.get('ProvisionsAllDevices'))
    aps = signed.get('aps-environment')
    check('APNs environment', aps in (['production'] if distribution else ['development', 'production'])
          and aps == allowed.get('aps-environment'))
    apple = 'com.apple.developer.applesignin'
    check('Sign in with Apple', 'Default' in signed.get(apple, []) and bool(allowed.get(apple)))
    tap = 'com.apple.developer.proximity-reader.payment.acceptance'
    check('Tap to Pay on iPhone in provisioning profile', allowed.get(tap) is True)
    check('Tap to Pay on iPhone in app signature', signed.get(tap) is True)
    domains = 'com.apple.developer.associated-domains'
    check('Associated domain for password reset', 'applinks:' + host in signed.get(domains, []) and bool(allowed.get(domains)))
    check('Remote notifications in background', 'remote-notification' in info.get('UIBackgroundModes', []))
    check('Xero return scheme', any('tradiemate' in item.get('CFBundleURLSchemes', [])
                                    for item in info.get('CFBundleURLTypes', [])))
    check('Bundled Firebase configuration', firebase.get('BUNDLE_ID') == info.get('CFBundleIdentifier')
          and all(firebase.get(k) for k in ('GOOGLE_APP_ID', 'GCM_SENDER_ID', 'API_KEY', 'PROJECT_ID')))
    if failures:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('app', type=Path)
    parser.add_argument('--host', required=True, help='Hostname from WEB_APP_URL, without scheme or path')
    parser.add_argument('--distribution', action='store_true', help='Require App Store signing and production APNs')
    args = parser.parse_args()
    verify(args.app, args.host, args.distribution)
