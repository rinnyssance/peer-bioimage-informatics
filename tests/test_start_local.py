import importlib.util
from pathlib import Path
import socket
import unittest
from unittest.mock import Mock,patch

spec=importlib.util.spec_from_file_location('peer_start',Path(__file__).resolve().parents[1]/'scripts/start-local.py')
launcher=importlib.util.module_from_spec(spec);spec.loader.exec_module(launcher)


class LauncherTests(unittest.TestCase):
    def test_busy_port_fails_without_touching_owner(self):
        with socket.socket() as owner:
            owner.bind(('127.0.0.1',0));owner.listen()
            with self.assertRaisesRegex(RuntimeError,'already in use'):
                launcher.require_free_port(owner.getsockname()[1])
            self.assertGreater(owner.fileno(),0)

    def test_cleanup_only_owns_explicit_children(self):
        live=Mock();live.poll.return_value=None;live.pid=789123
        exited=Mock();exited.poll.return_value=0
        unrelated=Mock()
        with patch.object(launcher.subprocess,'run') as taskkill:
            launcher.stop_children([live,exited])
            if launcher.sys.platform=='win32':self.assertEqual(taskkill.call_args.args[0],['taskkill','/PID','789123','/T','/F'])
            else:live.terminate.assert_called_once()
        exited.terminate.assert_not_called();unrelated.terminate.assert_not_called()
        live.wait.assert_called_once_with(timeout=5)

    def test_local_server_security_policy_is_unchanged(self):
        root=Path(__file__).resolve().parents[1]
        text=(root/'local_engine/server.py').read_text()
        self.assertIn('ThreadingHTTPServer(("127.0.0.1", PORT)',text)
        self.assertNotIn('github.io',text)


if __name__=='__main__':unittest.main()
