"""Exercise the production release path with a temporary artifact and no network."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import deploy


class DeployTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dist = Path(tmp.name) / 'dist'
        self.items = {
            'game': dict(status='published', thumbnail='card.png'),
            'hidden': dict(status='unlisted'),
            'draft': dict(status='draft'),
            'bucketindex': dict(status='published', localInputs=['video.mp4'], thumbnail='poster.png'),
        }
        for key in ('index.html', 'experiments.json', 'gallery/site.css', 'gallery/site.js',
                    'gallery/mark.svg', 'gallery/share.jpg', 'game/index.html', 'game/card.png',
                    'hidden/index.html', 'draft/index.html', 'bucketindex/index.html',
                    'bucketindex/demo.mp4', 'other/old', 'private.txt'):
            path = self.dist / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(key)
        self.release = deploy.plan(self.dist, self.items)
        env = dict(GITHUB_REPOSITORY='ajfisher/experiments', GITHUB_REF='refs/heads/main',
                   GITHUB_EVENT_NAME='push', EXPERIMENTS_DISTRIBUTION='test-id')
        settings = patch.dict(os.environ, env)
        settings.start()
        self.addCleanup(settings.stop)

    def test_artifact(self):
        staged = self.dist.parent / 'release'
        deploy.stage(self.dist, self.release, staged)
        self.assertEqual(set(p.relative_to(staged).as_posix() for p in staged.rglob('*') if p.is_file()),
                         {'index.html', 'experiments.json', 'gallery/site.css', 'gallery/site.js',
                          'gallery/mark.svg', 'gallery/share.jpg', 'game/index.html', 'game/card.png',
                          'hidden/index.html'})
        self.assertEqual(deploy.plan(staged, self.items), self.release)
        self.assertEqual(self.release.manual, ['/bucketindex/', '/bucketindex/poster.png'])
        self.assertEqual(self.release.paths, ['/', '/index.html', '/experiments.json', '/gallery/*',
                                              '/game', '/game/*', '/hidden', '/hidden/*'])

    def test_incomplete_or_unsafe(self):
        cover = self.dist / 'game/card.png'
        cover.unlink()
        with self.assertRaisesRegex(ValueError, 'game/card.png'):
            deploy.plan(self.dist, self.items)
        cover.symlink_to(self.dist / 'private.txt')
        with self.assertRaisesRegex(ValueError, 'game/card.png'):
            deploy.plan(self.dist, self.items)

    @patch('deploy.aws')
    @patch('deploy.check_url')
    def test_preflight(self, check, aws):
        for key, value in [('GITHUB_REF', 'refs/heads/other'), ('GITHUB_EVENT_NAME', 'pull_request'),
                           ('GITHUB_REPOSITORY', 'other/repo'), ('EXPERIMENTS_DISTRIBUTION', '')]:
            with patch.dict(os.environ, {key: value}), self.assertRaises(RuntimeError):
                deploy.publish(self.dist, self.release)
        check.assert_not_called()
        check.side_effect = RuntimeError('missing study')
        with self.assertRaisesRegex(RuntimeError, 'missing study'):
            deploy.publish(self.dist, self.release)
        aws.assert_not_called()

    @patch('deploy.aws', return_value='test-invalidation')
    @patch('deploy.check_url')
    def test_publish_order(self, check, aws):
        deploy.publish(self.dist, self.release)
        calls = [call.args for call in aws.call_args_list]
        uploads = calls[:-2]
        self.assertTrue(all(args[:2] == ('s3api', 'put-object') for args in uploads))
        self.assertEqual([args[args.index('--key') + 1] for args in uploads], self.release.files)
        self.assertEqual(self.release.files[-2:], ['experiments.json', 'index.html'])
        self.assertLess(self.release.files.index('game/card.png'), self.release.files.index('game/index.html'))
        self.assertEqual(calls[-2][:2], ('cloudfront', 'create-invalidation'))
        self.assertEqual(calls[-1][-2:], ('--id', 'test-invalidation'))
        check.assert_any_call('/', b'index.html')
        check.assert_any_call('/experiments.json', b'experiments.json')
        for path in ('/game', '/game/', '/hidden', '/hidden/'):
            check.assert_any_call(path, (path.strip('/') + '/index.html').encode())

    @patch('deploy.aws', side_effect=RuntimeError('upload failed'))
    @patch('deploy.check_url')
    def test_stop_on_failure(self, check, aws):
        with self.assertRaisesRegex(RuntimeError, 'upload failed'):
            deploy.publish(self.dist, self.release)
        aws.assert_called_once()
        self.assertEqual(check.call_count, 2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
